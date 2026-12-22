import { db } from "@/lib/db.server";
import { billingChanged, paymentStatus } from "@/features/billing/status";
import type { Role } from "@/features/auth/roles";

import { FIELDS, type Entity } from "../fields";

type Row = Record<string, unknown>;

/** Form values -> Prisma data (dates, booleans, decimals). */
function toDb(entity: Entity, data: Row) {
  const out: Row = {};
  for (const f of FIELDS[entity]) {
    if (f.hidden) continue;
    const v = data[f.name];
    if (f.kind === "date") out[f.name] = v ? new Date(`${v}T00:00:00Z`) : null;
    else if ((entity === "driver" && f.name === "active") || f.name === "doNotUse" || f.name === "reefer") out[f.name] = f.name === "active" ? v !== "false" : v === "true";
    else if (f.kind === "number" && ["year", "payTriggerDays", "loadedMiles", "deadheadMiles", "odometer"].includes(f.name)) out[f.name] = v == null ? null : Math.round(v as number);
    else out[f.name] = v ?? null;
  }
  // enums and required numbers must not be null: let the column default apply instead
  for (const [k, v] of Object.entries(out)) if (v === null && FIELDS[entity].find((f) => f.name === k)?.kind === "select") delete out[k];
  // Lane stays the short state pair ("OH-PA") used by reports; it follows the route fields.
  if (entity === "load" && out.pickupState && out.deliveryState) out.lane = `${out.pickupState}-${out.deliveryState}`;
  return out;
}

/** Prisma row -> plain JSON for the browser. */
export type Json = string | number | null;
function toJson(entity: Entity, row: Row): Record<string, Json> {
  const out: Record<string, Json> = { id: row.id as string };
  for (const f of FIELDS[entity]) {
    const v = row[f.name];
    if (v instanceof Date) out[f.name] = v.toISOString().slice(0, 10);
    else if (v != null && typeof v === "object" && "toNumber" in v) out[f.name] = (v as { toNumber(): number }).toNumber();
    else if (typeof v === "boolean") out[f.name] = String(v);
    else out[f.name] = (v as Json) ?? null;
  }
  if (entity === "fuel") {
    const g = Number(out.gallons) || 0;
    out.pricePerGallon = g ? (Number(out.amount) / g).toFixed(3) : null;
    if (typeof out.state === "string") out.state = out.state.toUpperCase();
  }
  if (entity === "load") {
    const end = (c: Json, st: Json) => (c && st ? `${c}, ${st}` : (st ?? c));
    if (out.pickupState || out.pickupCity) out.lane = `${end(out.pickupCity, out.pickupState) ?? "?"} → ${end(out.deliveryCity, out.deliveryState) ?? "?"}`;
    const loaded = Number(out.loadedMiles) || 0;
    const dh = Number(out.deadheadMiles) || 0;
    const total = loaded + dh;
    const pay = (Number(out.rate) || 0) + (Number(out.detention) || 0) + (Number(out.extras) || 0);
    out.ratePerMile = total ? (pay / total).toFixed(2) : null;
    out.deadheadPct = total ? `${Math.round((dh / total) * 100)}%` : null;
  }
  return out;
}

const delegate = (entity: Entity) =>
  ({ driver: db().driver, truck: db().truck, trailer: db().trailer, broker: db().broker, load: db().load, expense: db().expense, fuel: db().fuelPurchase })[entity] as unknown as {
    findMany(a: object): Promise<Row[]>;
    create(a: object): Promise<Row>;
    update(a: object): Promise<Row>;
  };

const ORDER: Record<Entity, object> = {
  driver: { name: "asc" },
  truck: { unit: "asc" },
  trailer: { unit: "asc" },
  broker: { name: "asc" },
  load: [{ pickupDate: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
  expense: [{ date: "desc" }, { createdAt: "desc" }],
  fuel: [{ date: "desc" }, { createdAt: "desc" }],
};

/** Drivers only ever see their own loads. */
export async function list(entity: Entity, user: { id: string; role: Role }) {
  const where = entity === "load" && user.role === "DRIVER" ? { driver: { userId: user.id } } : {};
  const rows = await delegate(entity).findMany({ where, orderBy: ORDER[entity], ...(entity === "load" ? { take: 2000 } : {}) });
  // Unit numbers sort like numbers (21 before 209).
  if (entity === "truck" || entity === "trailer") rows.sort((a, b) => String(a.unit).localeCompare(String(b.unit), undefined, { numeric: true }));
  return rows.map((r) => toJson(entity, r));
}

export async function save(entity: Entity, id: string | undefined, data: Row) {
  const d = toDb(entity, data);
  if (entity === "load") {
    const prev = id
      ? await db().load.findUnique({ where: { id }, select: { status: true, invoicedOn: true, fundedOn: true, paidOn: true, amountPaid: true } })
      : null;
    const prevStatus = prev?.status ?? null;
    if (prev && d.status === prevStatus && billingChanged(prev, d)) {
      // Status untouched: billing fields decide (clearing a payment un-pays; an amount pays).
      d.status = paymentStatus(prev.status, prev.paidOn !== null || prev.amountPaid !== null, {
        invoicedOn: d.invoicedOn, fundedOn: d.fundedOn, paidOn: d.paidOn, amountPaid: d.amountPaid,
      });
    } else if (d.amountPaid !== null && d.amountPaid !== undefined && d.status !== "CANCELLED") {
      d.status = "PAID";
    }
    Object.assign(d, statusDates(prevStatus, d.status as LoadStatus, {
      invoicedOn: (d.invoicedOn as Date | null | undefined) ?? null,
      paidOn: (d.paidOn as Date | null | undefined) ?? null,
    }));
  }
  if (entity === "broker" && typeof d.name === "string") {
    const name = d.name.trim();
    d.name = name;
    const dup = await db().broker.findFirst({
      where: { name: { equals: name, mode: "insensitive" }, ...(id ? { NOT: { id } } : {}) },
      select: { doNotUse: true },
    });
    if (dup) throw new Error(dup.doNotUse ? `“${name}” is already a broker, marked do not use.` : `A broker named “${name}” already exists.`);
  }
  let row: Row;
  try {
    row = id ? await delegate(entity).update({ where: { id }, data: d }) : await delegate(entity).create({ data: d });
  } catch (e) {
    // Unique field already used (truck/trailer unit, broker MC): say so plainly.
    if ((e as { code?: string }).code === "P2002") {
      const what = entity === "broker" ? "A broker with this MC # already exists." : entity === "truck" || entity === "trailer" ? `A ${entity} with this unit number already exists.` : "That value is already used by another record.";
      throw new Error(what);
    }
    throw e;
  }
  return row.id as string;
}

/** Pick lists for relation fields, one query each. */
export async function options() {
  const [driver, truck, trailer, broker] = await Promise.all([
    db().driver.findMany({ select: { id: true, name: true, truckId: true }, orderBy: { name: "asc" } }),
    db().truck.findMany({ select: { id: true, unit: true }, orderBy: { unit: "asc" } }),
    db().trailer.findMany({ select: { id: true, unit: true }, orderBy: { unit: "asc" } }),
    db().broker.findMany({ select: { id: true, name: true, doNotUse: true }, orderBy: { name: "asc" } }),
  ]);
  return {
    driver: driver.map((d) => ({ id: d.id, label: d.name, truckId: d.truckId })),
    truck: truck.map((t) => ({ id: t.id, label: t.unit })),
    trailer: trailer.map((t) => ({ id: t.id, label: t.unit })),
    broker: broker.map((b) => ({ id: b.id, name: b.name, label: b.doNotUse ? `⚠ ${b.name} (do not use)` : b.name })),
  };
}

/** MPG per fill-up: miles since the truck's previous fill-up with an odometer / gallons bought now. Reefer fuel excluded. */
function addMpg(rows: Record<string, Json>[]) {
  const byTruck = new Map<string, Record<string, Json>[]>();
  for (const r of rows) {
    if (!r.truckId || r.odometer == null || r.reefer === "true") continue;
    const list = byTruck.get(String(r.truckId)) ?? [];
    list.push(r);
    byTruck.set(String(r.truckId), list);
  }
  for (const list of byTruck.values()) {
    list.sort((a, b) => Number(a.odometer) - Number(b.odometer));
    for (let i = 1; i < list.length; i++) {
      const miles = Number(list[i]!.odometer) - Number(list[i - 1]!.odometer);
      const g = Number(list[i]!.gallons);
      if (miles > 0 && g > 0) list[i]!.mpg = (miles / g).toFixed(2);
    }
  }
}

/** Set the status of several loads at once, filling invoiced/paid dates where missing. */
type LoadStatus = "BOOKED" | "IN_TRANSIT" | "DELIVERED" | "INVOICED" | "PAID" | "CANCELLED";
const RANK: Record<string, number> = { BOOKED: 0, IN_TRANSIT: 1, DELIVERED: 2, INVOICED: 3, PAID: 4 };

/** Today in the office (Eastern time), as a date. */
function officeToday() {
  return new Date(`${new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" })}T00:00:00Z`);
}

/** Dates that go with a status change. Only a real change fills or clears anything. */
function statusDates(from: string | null, to: LoadStatus, cur: { invoicedOn: Date | null; paidOn: Date | null }) {
  const out: { invoicedOn?: Date | null; paidOn?: Date | null; amountPaid?: null } = {};
  if (from === to || to === "CANCELLED") return out;
  const today = officeToday();
  if ((to === "INVOICED" || to === "PAID") && !cur.invoicedOn) out.invoicedOn = today;
  if (to === "PAID" && !cur.paidOn) out.paidOn = today;
  if (from === "PAID" && to !== "PAID") { out.paidOn = null; out.amountPaid = null; }
  if (RANK[to] !== undefined && RANK[to] <= 2 && from !== null) out.invoicedOn = null;
  return out;
}

/** Change one load's status from the list. */
export async function setLoadStatus(id: string, status: LoadStatus) {
  const cur = await db().load.findUniqueOrThrow({ where: { id }, select: { status: true, invoicedOn: true, paidOn: true } });
  await db().load.update({ where: { id }, data: { status, ...statusDates(cur.status, status, cur) } });
}

export async function bulkLoadStatus(ids: string[], status: "INVOICED" | "PAID", date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  await db().$transaction([
    db().load.updateMany({ where: { id: { in: ids }, invoicedOn: null }, data: { invoicedOn: d } }),
    ...(status === "PAID" ? [db().load.updateMany({ where: { id: { in: ids }, paidOn: null }, data: { paidOn: d } })] : []),
    db().load.updateMany({ where: { id: { in: ids } }, data: { status } }),
  ]);
  return ids.length;
}

/** Next company load number: highest numeric one + 1. */
export async function nextLoadNumber() {
  const rows = await db().$queryRaw<{ n: bigint | null }[]>`select max(("loadNumber")::bigint) as n from app.load where "loadNumber" ~ '^[0-9]{1,15}$'`;
  return rows[0]?.n != null ? String(Number(rows[0].n) + 1) : "";
}
