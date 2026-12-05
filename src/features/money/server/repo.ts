import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db.server";

const n = (v: Prisma.Decimal | null | undefined) => (v ? v.toNumber() : 0);
const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/** Revenue and costs by month for a year, cost per mile per truck, IFTA gallons by state per quarter. */
export async function overview(year: number) {
  const from = new Date(Date.UTC(year, 0, 1));
  const to = new Date(Date.UTC(year + 1, 0, 1));
  const inYear = { gte: from, lt: to };
  const [loads, settlements, expenses, fuel, trucks] = await Promise.all([
    db().load.findMany({
      where: { status: { not: "CANCELLED" }, OR: [{ deliveryDate: inYear }, { deliveryDate: null, pickupDate: inYear }] },
      select: { rate: true, detention: true, extras: true, loadedMiles: true, deadheadMiles: true, pickupDate: true, deliveryDate: true, truckId: true },
    }),
    db().settlement.findMany({ where: { status: { not: "DRAFT" }, periodEnd: inYear }, select: { driverPay: true, periodEnd: true } }),
    db().expense.findMany({ where: { date: inYear }, select: { amount: true, date: true, truckId: true, category: true } }),
    db().fuelPurchase.findMany({ where: { date: inYear }, select: { amount: true, gallons: true, date: true, truckId: true, state: true } }),
    db().truck.findMany({ select: { id: true, unit: true } }),
  ]);

  const months = Array.from({ length: 12 }, (_, m) => ({ month: m + 1, revenue: 0, driverPay: 0, fuel: 0, expenses: 0, profit: 0 }));
  const truckStats = new Map<string, { unit: string; revenue: number; cost: number; loaded: number; empty: number }>(
    trucks.map((t) => [t.id, { unit: t.unit, revenue: 0, cost: 0, loaded: 0, empty: 0 }]),
  );
  for (const l of loads) {
    const d = l.deliveryDate ?? l.pickupDate;
    const pay = n(l.rate) + n(l.detention) + n(l.extras);
    if (d) months[d.getUTCMonth()]!.revenue += pay;
    const t = l.truckId ? truckStats.get(l.truckId) : undefined;
    if (t) {
      t.revenue += pay;
      t.loaded += l.loadedMiles ?? 0;
      t.empty += l.deadheadMiles ?? 0;
    }
  }
  for (const s of settlements) months[s.periodEnd.getUTCMonth()]!.driverPay += n(s.driverPay);
  for (const e of expenses) {
    months[e.date.getUTCMonth()]!.expenses += n(e.amount);
    const t = e.truckId ? truckStats.get(e.truckId) : undefined;
    if (t) t.cost += n(e.amount);
  }
  const ifta = new Map<string, number[]>();
  for (const f of fuel) {
    months[f.date.getUTCMonth()]!.fuel += n(f.amount);
    const t = f.truckId ? truckStats.get(f.truckId) : undefined;
    if (t) t.cost += n(f.amount);
    const st = (f.state ?? "??").toUpperCase();
    const q = ifta.get(st) ?? [0, 0, 0, 0];
    q[Math.floor(f.date.getUTCMonth() / 3)]! += n(f.gallons);
    ifta.set(st, q);
  }
  for (const m of months) m.profit = m.revenue - m.driverPay - m.fuel - m.expenses;

  const perTruck = [...truckStats.values()]
    .filter((t) => t.revenue || t.cost)
    .map((t) => {
      const miles = t.loaded + t.empty;
      return {
        unit: t.unit,
        revenue: t.revenue,
        cost: t.cost,
        miles,
        costPerMile: miles ? t.cost / miles : null,
        revenuePerMile: miles ? t.revenue / miles : null,
        deadheadPct: miles ? Math.round((t.empty / miles) * 100) : null,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);

  return {
    year,
    months,
    totals: months.reduce((a, m) => ({ revenue: a.revenue + m.revenue, driverPay: a.driverPay + m.driverPay, fuel: a.fuel + m.fuel, expenses: a.expenses + m.expenses, profit: a.profit + m.profit }), { revenue: 0, driverPay: 0, fuel: 0, expenses: 0, profit: 0 }),
    perTruck,
    ifta: [...ifta.entries()].map(([state, q]) => ({ state, q })).sort((a, b) => a.state.localeCompare(b.state)),
  };
}

/** Delivered or invoiced loads not paid yet, oldest first, with totals per broker. */
export async function receivables() {
  const loads = await db().load.findMany({
    where: { status: { in: ["DELIVERED", "INVOICED"] } },
    select: { id: true, loadNumber: true, rate: true, detention: true, extras: true, status: true, invoicedOn: true, deliveryDate: true, pickupDate: true, broker: { select: { id: true, name: true } } },
  });
  const today = Date.now();
  const rows = loads
    .map((l) => {
      const since = l.invoicedOn ?? l.deliveryDate ?? l.pickupDate;
      return {
        id: l.id,
        loadNumber: l.loadNumber,
        broker: l.broker?.name ?? "No broker",
        amount: n(l.rate) + n(l.detention) + n(l.extras),
        status: l.status,
        invoicedOn: iso(l.invoicedOn),
        age: since ? Math.floor((today - since.getTime()) / 86_400_000) : null,
      };
    })
    .sort((a, b) => (b.age ?? -1) - (a.age ?? -1));
  const byBroker = new Map<string, { broker: string; amount: number; overdue: number; count: number }>();
  for (const r of rows) {
    const b = byBroker.get(r.broker) ?? { broker: r.broker, amount: 0, overdue: 0, count: 0 };
    b.amount += r.amount;
    b.count += 1;
    if ((r.age ?? 0) > 30) b.overdue += r.amount;
    byBroker.set(r.broker, b);
  }
  return {
    rows,
    brokers: [...byBroker.values()].sort((a, b) => b.overdue - a.overdue || b.amount - a.amount),
    total: rows.reduce((a, r) => a + r.amount, 0),
    overdue: rows.filter((r) => (r.age ?? 0) > 30).reduce((a, r) => a + r.amount, 0),
    notInvoiced: rows.filter((r) => r.status === "DELIVERED").length,
  };
}
