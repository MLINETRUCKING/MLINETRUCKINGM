import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db.server";

/** "2026-Q4" → first and last day of the quarter (UTC). */
export function quarterRange(q: string) {
  const [y, n] = [Number(q.slice(0, 4)), Number(q.slice(6))];
  return { from: new Date(Date.UTC(y, (n - 1) * 3, 1)), to: new Date(Date.UTC(y, n * 3, 0)) };
}

/** IFTA worksheet: miles and fuel by state, fleet MPG, taxable gallons and tax due per state. */
export async function quarter(q: string) {
  const { from, to } = quarterRange(q);
  const [miles, fuel, rates, trucks] = await Promise.all([
    db().iftaMiles.findMany({ where: { quarter: q }, include: { truck: { select: { unit: true } } } }),
    db().fuelPurchase.groupBy({ by: ["state"], where: { date: { gte: from, lte: to }, reefer: false }, _sum: { gallons: true, amount: true }, _count: true }),
    db().iftaRate.findMany({ where: { quarter: q } }),
    db().truck.findMany({ select: { id: true, unit: true }, orderBy: { unit: "asc" } }),
  ]);
  // Per-truck entries win over a fleet total, so miles are never counted twice.
  const hasTruck = miles.some((m) => m.truckId);
  const fleetIgnored = hasTruck && miles.some((m) => !m.truckId);
  const used = hasTruck ? miles.filter((m) => m.truckId) : miles;
  const totalMiles = used.reduce((a, m) => a + m.miles, 0);
  const states = new Set<string>([...used.map((m) => m.state), ...fuel.flatMap((f) => (f.state ? [f.state] : [])), ...rates.map((r) => r.state)]);
  const totalGallons = fuel.reduce((a, f) => a + Number(f._sum.gallons ?? 0), 0);
  const mpg = totalMiles && totalGallons ? totalMiles / totalGallons : null;
  const rows = [...states].sort().map((st) => {
    const m = used.filter((x) => x.state === st).reduce((a, x) => a + x.miles, 0);
    const f = fuel.find((x) => x.state === st);
    const paid = Number(f?._sum.gallons ?? 0);
    const taxable = mpg ? m / mpg : 0;
    const net = taxable - paid;
    const rate = rates.find((r) => r.state === st);
    const rateN = rate ? Number(rate.rate) : null;
    return {
      state: st,
      miles: m,
      taxableGallons: taxable.toFixed(2),
      paidGallons: paid.toFixed(2),
      netGallons: net.toFixed(2),
      rate: rateN == null ? "" : rateN.toFixed(4),
      due: rateN == null ? null : (net * rateN).toFixed(2),
    };
  });
  const noState = fuel.find((f) => !f.state);
  return {
    quarter: q,
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
    totalMiles,
    totalGallons: totalGallons.toFixed(2),
    mpg: mpg ? mpg.toFixed(2) : null,
    rows,
    totalDue: rows.reduce((a, r) => a + Number(r.due ?? 0), 0).toFixed(2),
    missingRates: rows.filter((r) => r.rate === "" && (r.miles || Number(r.paidGallons))).map((r) => r.state),
    fuelWithoutState: noState ? { count: noState._count, gallons: Number(noState._sum.gallons ?? 0).toFixed(2) } : null,
    fleetIgnored,
    entries: miles.map((m) => ({ id: m.id, truck: m.truck?.unit ?? null, state: m.state, miles: m.miles })),
    trucks,
  };
}

/** Replace a quarter's miles for one truck (or the fleet total when truckId is null). */
export async function setMiles(q: string, truckId: string | null, rows: { state: string; miles: number }[]) {
  await db().$transaction([
    db().iftaMiles.deleteMany({ where: { quarter: q, truckId } }),
    db().iftaMiles.createMany({ data: rows.map((r) => ({ quarter: q, truckId, state: r.state, miles: r.miles })) }),
  ]);
}

export async function setRates(q: string, rows: { state: string; rate: number | null }[]) {
  await db().$transaction(
    rows.map((r) =>
      r.rate == null
        ? db().iftaRate.deleteMany({ where: { quarter: q, state: r.state } })
        : db().iftaRate.upsert({
            where: { quarter_state: { quarter: q, state: r.state } },
            create: { quarter: q, state: r.state, rate: new Prisma.Decimal(r.rate) },
            update: { rate: new Prisma.Decimal(r.rate) },
          }),
    ),
  );
}
