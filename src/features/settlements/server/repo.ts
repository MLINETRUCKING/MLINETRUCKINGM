import { mdy } from "@/lib/dates";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db.server";
import type { Role } from "@/features/auth/roles";

import { ADDS, kindLabel } from "../kinds";

const D = (v: Prisma.Decimal | number | string | null | undefined) => new Prisma.Decimal(v ?? 0);
const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const day = (s: string) => new Date(`${s}T00:00:00Z`);

type Tx = Prisma.TransactionClient;

function termsText(d: { type: string; payType: string; payRate: Prisma.Decimal; payPeriod: string; payTrigger: string; payTriggerDays: number | null }) {
  const rate = d.payRate.toString();
  const how = d.payType === "PERCENT" ? `${rate}% of gross` : d.payType === "PER_MILE" ? `$${rate} per loaded mile` : `$${rate} per load`;
  const when = d.payTrigger === "CUSTOMER_PAID" ? "loads the customer has paid" : `${d.payTriggerDays ?? 15} days after paperwork`;
  return `${d.type === "OWNER_OPERATOR" ? "Owner-operator" : "Company driver"} · ${how} · ${d.payPeriod === "WEEKLY" ? "weekly" : "every two weeks"} · ${when}`;
}

/** Recompute totals from the attached loads and lines (inside a transaction). */
async function recalc(tx: Tx, id: string) {
  const s = await tx.settlement.findUniqueOrThrow({
    where: { id },
    include: { driver: true, loads: { select: { rate: true, detention: true, extras: true, loadedMiles: true } }, lines: { select: { kind: true, amount: true } } },
  });
  const gross = s.loads.reduce((a, l) => a.add(D(l.rate)).add(D(l.detention)).add(D(l.extras)), D(0));
  const r = s.driver.payRate;
  const driverPay =
    s.driver.payType === "PERCENT"
      ? gross.mul(r).div(100)
      : s.driver.payType === "PER_MILE"
        ? s.loads.reduce((a, l) => a.add(D(l.loadedMiles ?? 0).mul(r)), D(0))
        : r.mul(s.loads.length);
  const deductions = s.lines.reduce((a, l) => (ADDS.has(l.kind) ? a.sub(D(l.amount)) : a.add(D(l.amount))), D(0));
  const net = driverPay.sub(deductions);
  await tx.settlement.update({
    where: { id },
    data: { gross: gross.toDecimalPlaces(2), driverPay: driverPay.toDecimalPlaces(2), deductions: deductions.toDecimalPlaces(2), net: net.toDecimalPlaces(2) },
  });
}

async function assertDraft(tx: Tx, id: string) {
  const s = await tx.settlement.findUniqueOrThrow({ where: { id }, select: { status: true } });
  if (s.status !== "DRAFT") throw new Error("This statement is approved and locked.");
}

/** Loads that could go on a statement: the driver's, delivered in the period, not yet settled. */
function eligibleWhere(driverId: string, start: Date, end: Date, paidOnly: boolean): Prisma.LoadWhereInput {
  return {
    driverId,
    settlementId: null,
    status: paidOnly ? "PAID" : { in: ["DELIVERED", "INVOICED", "PAID"] },
    OR: [{ deliveryDate: { gte: start, lte: end } }, { deliveryDate: null, pickupDate: { gte: start, lte: end } }],
  };
}

/** Loads a new statement would list: this driver's not-yet-settled loads dated in the range. */
export async function previewLoads(driverId: string, periodStart: string, periodEnd: string) {
  const start = day(periodStart);
  const end = day(periodEnd);
  const rows = await db().load.findMany({
    where: {
      driverId,
      settlementId: null,
      status: { not: "CANCELLED" },
      OR: [{ deliveryDate: { gte: start, lte: end } }, { deliveryDate: null, pickupDate: { gte: start, lte: end } }],
    },
    select: { id: true, loadNumber: true, status: true, pickupDate: true, deliveryDate: true, rate: true, detention: true, extras: true, broker: { select: { name: true } } },
    orderBy: [{ pickupDate: "asc" }],
  });
  return rows.map((l) => ({
    id: l.id,
    loadNumber: l.loadNumber,
    broker: l.broker?.name ?? null,
    status: l.status as string,
    date: iso(l.deliveryDate ?? l.pickupDate),
    pay: D(l.rate).add(D(l.detention)).add(D(l.extras)).toFixed(2),
  }));
}

export async function create(input: { driverId: string; periodStart: string; periodEnd: string; payDate?: string | null; loadIds?: string[] }) {
  const start = day(input.periodStart);
  const end = day(input.periodEnd);
  if (end < start) throw new Error("The period ends before it starts.");
  return db().$transaction(async (tx) => {
    const d = await tx.driver.findUniqueOrThrow({ where: { id: input.driverId } });
    const s = await tx.settlement.create({
      data: { driverId: d.id, periodStart: start, periodEnd: end, payDate: input.payDate ? day(input.payDate) : null, terms: termsText(d) },
    });
    await tx.load.updateMany({
      where: input.loadIds ? { id: { in: input.loadIds }, driverId: d.id, settlementId: null } : eligibleWhere(d.id, start, end, d.payTrigger === "CUSTOMER_PAID"),
      data: { settlementId: s.id },
    });
    // Fixed deductions: every statement, or monthly ones on the statement whose period includes the 1st.
    const hasFirst = start.getUTCDate() === 1 || start.getUTCMonth() !== end.getUTCMonth() || start.getUTCFullYear() !== end.getUTCFullYear();
    const fixed = await tx.driverDeduction.findMany({ where: { driverId: d.id, active: true } });
    const lines = fixed.filter((f) => f.frequency === "PERIOD" || hasFirst);
    if (lines.length) {
      await tx.settlementLine.createMany({
        data: lines.map((f) => ({ settlementId: s.id, kind: f.kind, description: f.description ?? (f.frequency === "MONTHLY" ? "Monthly" : "Fixed"), date: end, amount: f.amount })),
      });
    }
    await recalc(tx, s.id);
    return s.id;
  });
}

export async function list(user: { id: string; role: Role }) {
  const rows = await db().settlement.findMany({
    where: user.role === "DRIVER" ? { driver: { userId: user.id }, status: { not: "DRAFT" } } : {},
    include: { driver: { select: { name: true } }, _count: { select: { loads: true } } },
    orderBy: [{ periodEnd: "desc" }, { number: "desc" }],
    take: 300,
  });
  return rows.map((s, i) => ({
    previousGross: rows.slice(i + 1).find((p) => p.driverId === s.driverId)?.gross.toFixed(2) ?? null,
    id: s.id,
    number: s.number,
    driver: s.driver.name,
    period: `${mdy(iso(s.periodStart))} – ${mdy(iso(s.periodEnd))}`,
    payDate: iso(s.payDate),
    status: s.status,
    loads: s._count.loads,
    gross: s.gross.toFixed(2),
    net: s.net.toFixed(2),
  }));
}

export async function detail(id: string, user: { id: string; role: Role }) {
  const s = await db().settlement.findUnique({
    where: { id },
    include: {
      driver: { select: { id: true, name: true, userId: true, type: true, truckId: true } },
      loads: { include: { broker: { select: { name: true } } }, orderBy: { pickupDate: "asc" } },
      lines: { orderBy: [{ date: "asc" }, { kind: "asc" }] },
    },
  });
  if (!s) return null;
  if (user.role === "DRIVER" && (s.driver.userId !== user.id || s.status === "DRAFT")) return null;
  // Escrow held to date: every escrow line on approved or paid statements.
  const escrow = await db().settlementLine.aggregate({
    where: { kind: "ESCROW", settlement: { driverId: s.driverId, status: { in: ["APPROVED", "PAID"] } } },
    _sum: { amount: true },
  });
  const prev = await db().settlement.findFirst({
    where: { driverId: s.driverId, periodEnd: { lt: s.periodStart } },
    orderBy: { periodEnd: "desc" },
    select: { gross: true, periodStart: true, periodEnd: true, number: true },
  });
  // Company view of this period: what the loads earned the business after pay and costs.
  let companyPnl: null | { gross: string; driverPay: string; fuel: string; expenses: string; net: string; perMile: string | null } = null;
  if (user.role !== "DRIVER") {
    const range = { gte: s.periodStart, lte: s.periodEnd };
    const who = { OR: [{ driverId: s.driverId }, ...(s.driver.truckId ? [{ truckId: s.driver.truckId }] : [])] };
    const company = s.driver.type === "COMPANY";
    const [fuel, exp] = company
      ? await Promise.all([
          db().fuelPurchase.aggregate({ where: { date: range, ...who }, _sum: { amount: true } }),
          db().expense.aggregate({ where: { date: range, ...who }, _sum: { amount: true } }),
        ])
      : [{ _sum: { amount: null } }, { _sum: { amount: null } }];
    const miles = s.loads.reduce((a, l) => a + (l.loadedMiles ?? 0) + (l.deadheadMiles ?? 0), 0);
    const gross = D(s.gross);
    // Owner-operators pay their own fuel and costs; the company keeps gross minus their share.
    const net = gross.sub(s.driverPay).sub(D(fuel._sum.amount)).sub(D(exp._sum.amount));
    companyPnl = {
      gross: gross.toFixed(2),
      driverPay: s.driverPay.toFixed(2),
      fuel: D(fuel._sum.amount).toFixed(2),
      expenses: D(exp._sum.amount).toFixed(2),
      net: net.toFixed(2),
      perMile: miles ? net.div(miles).toFixed(2) : null,
    };
  }
  const candidates =
    s.status === "DRAFT" && user.role !== "DRIVER"
      ? await db().load.findMany({
          // Only loads near this period: older ones were paid before the app existed.
          where: {
            driverId: s.driverId,
            settlementId: null,
            status: { not: "CANCELLED" },
            OR: [
              { deliveryDate: { gte: new Date(s.periodStart.getTime() - 45 * 86_400_000), lte: new Date(s.periodEnd.getTime() + 14 * 86_400_000) } },
              { deliveryDate: null, pickupDate: { gte: new Date(s.periodStart.getTime() - 45 * 86_400_000), lte: new Date(s.periodEnd.getTime() + 14 * 86_400_000) } },
            ],
          },
          select: { id: true, loadNumber: true, lane: true, pickupDate: true, deliveryDate: true, rate: true, status: true },
          orderBy: { pickupDate: "desc" },
          take: 50,
        })
      : [];
  return {
    id: s.id,
    number: s.number,
    status: s.status,
    driver: s.driver.name,
    driverType: s.driver.type,
    terms: s.terms,
    periodStart: iso(s.periodStart)!,
    periodEnd: iso(s.periodEnd)!,
    payDate: iso(s.payDate),
    notes: s.notes,
    gross: s.gross.toFixed(2),
    driverPay: s.driverPay.toFixed(2),
    deductions: s.deductions.toFixed(2),
    net: s.net.toFixed(2),
    escrowHeld: D(escrow._sum.amount).toFixed(2),
    companyPnl,
    previous: prev ? { number: prev.number, gross: prev.gross.toFixed(2), period: `${iso(prev.periodStart)} – ${iso(prev.periodEnd)}` } : null,
    loads: s.loads.map((l) => ({
      id: l.id,
      loadNumber: l.loadNumber,
      broker: l.broker?.name ?? null,
      lane: l.lane,
      pickupDate: iso(l.pickupDate),
      loadedMiles: l.loadedMiles,
      pay: D(l.rate).add(D(l.detention)).add(D(l.extras)).toFixed(2),
      status: l.status,
    })),
    lines: s.lines.map((l) => ({ id: l.id, kind: l.kind, description: l.description, date: iso(l.date), amount: l.amount.toFixed(2) })),
    candidates: candidates.map((c) => ({ id: c.id, label: `${c.loadNumber} · ${c.lane ?? ""} · ${c.deliveryDate ? `delivered ${mdy(iso(c.deliveryDate))}` : `picked up ${mdy(iso(c.pickupDate))}`} · $${c.rate.toFixed(2)} · ${c.status.toLowerCase()}` })),
    skipped: s.status === "DRAFT" && user.role !== "DRIVER" ? await skipped(s.driverId, s.periodStart, s.periodEnd, s.id) : [],
  };
}

/** Driver's loads near the period that aren't on this statement, and why. */
async function skipped(driverId: string, start: Date, end: Date, selfId: string) {
  const DAY = 86_400_000;
  const d = await db().driver.findUnique({ where: { id: driverId }, select: { payTrigger: true } });
  const paidOnly = d?.payTrigger === "CUSTOMER_PAID";
  const near = { gte: new Date(start.getTime() - 7 * DAY), lte: new Date(end.getTime() + 7 * DAY) };
  const rows = await db().load.findMany({
    where: {
      driverId,
      status: { not: "CANCELLED" },
      OR: [{ settlementId: null }, { settlementId: { not: selfId } }],
      AND: [{ OR: [{ deliveryDate: near }, { deliveryDate: null, pickupDate: near }] }],
    },
    select: { id: true, loadNumber: true, status: true, pickupDate: true, deliveryDate: true, settlement: { select: { number: true } } },
    orderBy: { pickupDate: "asc" },
    take: 30,
  });
  return rows.map((l) => {
    const when = l.deliveryDate ?? l.pickupDate;
    const verb = l.deliveryDate ? "delivered" : "picked up";
    let reason: string;
    if (l.settlement) reason = `already on S-${l.settlement.number}`;
    else if (!when) reason = "no pickup or delivery date";
    else if (when < start) reason = `${verb} ${Math.round((start.getTime() - when.getTime()) / DAY)} day(s) before the period`;
    else if (when > end) reason = `${verb} ${Math.round((when.getTime() - end.getTime()) / DAY)} day(s) after the period`;
    else if (paidOnly && l.status !== "PAID") reason = "not marked paid yet (this driver is paid after the customer pays)";
    else if (!["DELIVERED", "INVOICED", "PAID"].includes(l.status)) reason = "not delivered yet";
    else reason = "ready: press Fetch loads";
    return { id: l.id, loadNumber: l.loadNumber, date: iso(when), reason };
  });
}

/** Attach every load that now qualifies (e.g. marked paid after the draft was made). */
export async function fetchLoads(settlementId: string) {
  return db().$transaction(async (tx) => {
    await assertDraft(tx, settlementId);
    const s = await tx.settlement.findUniqueOrThrow({
      where: { id: settlementId },
      select: { driverId: true, periodStart: true, periodEnd: true, driver: { select: { payTrigger: true } } },
    });
    const n = await tx.load.updateMany({
      where: eligibleWhere(s.driverId, s.periodStart, s.periodEnd, s.driver.payTrigger === "CUSTOMER_PAID"),
      data: { settlementId },
    });
    await recalc(tx, settlementId);
    return n.count;
  });
}

export async function addLine(input: { settlementId: string; kind: string; description?: string | null; date?: string | null; amount: number }) {
  await db().$transaction(async (tx) => {
    await assertDraft(tx, input.settlementId);
    await tx.settlementLine.create({
      data: { settlementId: input.settlementId, kind: input.kind, description: input.description ?? null, date: input.date ? day(input.date) : null, amount: D(input.amount) },
    });
    await recalc(tx, input.settlementId);
  });
}

export async function removeLine(id: string) {
  await db().$transaction(async (tx) => {
    const l = await tx.settlementLine.findUniqueOrThrow({ where: { id } });
    await assertDraft(tx, l.settlementId);
    await tx.settlementLine.delete({ where: { id } });
    await recalc(tx, l.settlementId);
  });
}

export async function setLoad(settlementId: string, loadId: string, attach: boolean) {
  await db().$transaction(async (tx) => {
    await assertDraft(tx, settlementId);
    const s = await tx.settlement.findUniqueOrThrow({ where: { id: settlementId }, select: { driverId: true } });
    const n = await tx.load.updateMany({
      where: attach ? { id: loadId, driverId: s.driverId, settlementId: null } : { id: loadId, settlementId },
      data: { settlementId: attach ? settlementId : null },
    });
    if (n.count === 0) throw new Error("That load can't be changed on this statement.");
    await recalc(tx, settlementId);
  });
}

/** DRAFT -> APPROVED (locked) -> PAID. Back to DRAFT only from APPROVED. */
export async function setStatus(id: string, to: "DRAFT" | "APPROVED" | "PAID") {
  await db().$transaction(async (tx) => {
    const s = await tx.settlement.findUniqueOrThrow({ where: { id }, select: { status: true } });
    const ok = (s.status === "DRAFT" && to === "APPROVED") || (s.status === "APPROVED" && (to === "PAID" || to === "DRAFT"));
    if (!ok) throw new Error(`Can't move a ${s.status.toLowerCase()} statement to ${to.toLowerCase()}.`);
    await tx.settlement.update({
      where: { id },
      data: { status: to, approvedAt: to === "APPROVED" ? new Date() : to === "DRAFT" ? null : undefined, paidAt: to === "PAID" ? new Date() : undefined },
    });
  });
}

export async function remove(id: string) {
  await db().$transaction(async (tx) => {
    await assertDraft(tx, id);
    await tx.load.updateMany({ where: { settlementId: id }, data: { settlementId: null } });
    await tx.settlement.delete({ where: { id } });
  });
}

export async function driverOptions() {
  const ds = await db().driver.findMany({ where: { active: true }, select: { id: true, name: true, payPeriod: true }, orderBy: { name: "asc" } });
  return ds.map((d) => ({ id: d.id, label: d.name, period: d.payPeriod }));
}

// ————— Fixed deductions per driver —————

export async function deductions(driverId: string) {
  const rows = await db().driverDeduction.findMany({ where: { driverId }, orderBy: { createdAt: "asc" } });
  return rows.map((r) => ({ id: r.id, kind: r.kind, description: r.description, amount: r.amount.toFixed(2), frequency: r.frequency, active: r.active }));
}

export async function saveDeduction(input: { id?: string; driverId: string; kind: string; description?: string | null; amount: number; frequency: string; active: boolean }) {
  const data = { kind: input.kind, description: input.description ?? null, amount: D(input.amount), frequency: input.frequency, active: input.active };
  if (input.id) await db().driverDeduction.update({ where: { id: input.id, driverId: input.driverId }, data });
  else await db().driverDeduction.create({ data: { ...data, driverId: input.driverId } });
}

export async function deleteDeduction(id: string) {
  await db().driverDeduction.delete({ where: { id } });
}

/** Everything the printed driver statement needs, including year-to-date totals. */
export async function report(id: string, user: { id: string; role: Role }) {
  const s = await db().settlement.findUnique({
    where: { id },
    include: {
      driver: { select: { name: true, userId: true, address: true, phone: true, email: true, payType: true, payRate: true } },
      loads: { orderBy: { pickupDate: "asc" } },
      lines: { orderBy: [{ date: "asc" }, { kind: "asc" }] },
    },
  });
  if (!s) return null;
  if (user.role === "DRIVER" && (s.driver.userId !== user.id || s.status === "DRAFT")) return null;
  const year = s.periodEnd.getUTCFullYear();
  // Year to date: this statement plus approved/paid ones ending earlier in the same calendar year.
  const ytdWhere: Prisma.SettlementWhereInput = {
    driverId: s.driverId,
    periodEnd: { gte: day(`${year}-01-01`), lte: s.periodEnd },
    OR: [{ id: s.id }, { status: { in: ["APPROVED", "PAID"] } }],
  };
  const [company, ytdPay, ytdLines] = await Promise.all([
    db().company.findUnique({ where: { id: 1 } }),
    db().settlement.aggregate({ where: ytdWhere, _sum: { driverPay: true } }),
    db().settlementLine.groupBy({ by: ["kind"], where: { settlement: ytdWhere }, _sum: { amount: true } }),
  ]);
  type L = (typeof s.loads)[number];
  const r = s.driver.payRate;
  const place = (city: string | null, st: string | null) => [city, st].filter(Boolean).join(", ");
  const route = (l: L) =>
    l.pickupCity || l.deliveryCity ? `${place(l.pickupCity, l.pickupState)} to ${place(l.deliveryCity, l.deliveryState)}` : (l.lane ?? "");
  const base =
    s.driver.payType === "PERCENT" ? `Base Pay ${r.toString()}%` : s.driver.payType === "PER_MILE" ? `$${r.toString()} / mile` : "Flat per load";
  const pay = (l: L) => {
    const gross = D(l.rate).add(D(l.detention)).add(D(l.extras));
    const basePay =
      s.driver.payType === "PERCENT" ? D(l.rate).mul(r).div(100) : s.driver.payType === "PER_MILE" ? D(l.loadedMiles ?? 0).mul(r) : r;
    const accessory = s.driver.payType === "PERCENT" ? D(l.detention).add(D(l.extras)).mul(r).div(100) : D(0);
    return { gross, basePay, accessory };
  };
  const additions = s.lines.filter((l) => ADDS.has(l.kind));
  const advances = s.lines.filter((l) => l.kind === "ADVANCE");
  const deductions = s.lines.filter((l) => !ADDS.has(l.kind) && l.kind !== "ADVANCE");
  const sum = (ls: typeof s.lines) => ls.reduce((a, l) => a.add(D(l.amount)), D(0));
  const grossEarnings = D(s.driverPay).add(sum(additions));
  const ded = sum(deductions);
  const adv = sum(advances);
  const ytdAdds = ytdLines.filter((g) => ADDS.has(g.kind)).reduce((a, g) => a.add(D(g._sum.amount)), D(0));
  const ytdGross = D(ytdPay._sum.driverPay).add(ytdAdds);
  const ytdDed = ytdLines.filter((g) => !ADDS.has(g.kind) && g.kind !== "ADVANCE");
  const ytdAdv = ytdLines.filter((g) => g.kind === "ADVANCE").reduce((a, g) => a.add(D(g._sum.amount)), D(0));
  const ytdDedTotal = ytdDed.reduce((a, g) => a.add(D(g._sum.amount)), D(0));
  const f = (d: Prisma.Decimal) => d.toFixed(2);
  const usDate = (d: Date | null) => {
    const x = iso(d);
    return x ? `${x.slice(5, 7)}/${x.slice(8, 10)}/${x.slice(0, 4)}` : null;
  };
  const memo = (desc: string | null, date: Date | null) => [desc, usDate(date)].filter(Boolean).join(" · ");
  const lineOut = (l: (typeof s.lines)[number]) => ({ category: kindLabel(l.kind), memo: memo(l.description, l.date), amount: f(D(l.amount)) });
  return {
    number: s.number,
    status: s.status,
    periodStart: iso(s.periodStart)!,
    periodEnd: iso(s.periodEnd)!,
    payDate: iso(s.payDate ?? s.paidAt),
    notes: s.notes,
    company: company ? { name: company.name, address: company.address, phone: company.phone, email: company.email, mc: company.mc, dot: company.dot } : null,
    driver: { name: s.driver.name, address: s.driver.address, phone: s.driver.phone, email: s.driver.email },
    summary: {
      grossEarnings: f(grossEarnings),
      deductions: f(ded),
      netEarnings: f(grossEarnings.sub(ded)),
      advances: f(adv),
      netPay: f(grossEarnings.sub(ded).sub(adv)),
    },
    loads: s.loads.map((l) => {
      const p = pay(l);
      return {
        trip: l.loadNumber,
        brokerLoad: l.brokerLoadNumber,
        date: iso(l.pickupDate),
        route: route(l),
        pickup: place(l.pickupCity, l.pickupState),
        delivery: place(l.deliveryCity, l.deliveryState),
        details: base,
        grossRevenue: f(p.gross),
        driverPay: f(p.basePay),
        accessory: f(p.accessory),
        amount: f(p.basePay.add(p.accessory)),
      };
    }),
    additions: additions.map((l) => ({ date: iso(l.date), memo: l.description ?? kindLabel(l.kind), amount: f(D(l.amount)) })),
    grossRevenue: f(D(s.gross)),
    deductionLines: deductions.map(lineOut),
    deductionSubtotal: f(ded),
    advanceLines: advances.map(lineOut),
    ytd: {
      year,
      gross: f(ytdGross),
      deductions: ytdDed.map((g) => ({ category: kindLabel(g.kind), amount: f(D(g._sum.amount)) })),
      deductionTotal: f(ytdDedTotal),
      net: f(ytdGross.sub(ytdDedTotal)),
      advances: f(ytdAdv),
    },
  };
}
