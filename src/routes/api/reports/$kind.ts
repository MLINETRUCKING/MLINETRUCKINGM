import { createFileRoute } from "@tanstack/react-router";

import type { Role } from "@/features/auth/roles";
import { auth } from "@/features/auth/server/auth";
import { db } from "@/lib/db.server";

const esc = (v: unknown) => {
  const s = v == null ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (head: string[], rows: unknown[][]) => [head, ...rows].map((r) => r.map(esc).join(",")).join("\n");
const day = (s: string | null, fallback: Date) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : fallback);

/** CSV exports for the accountant: /api/reports/loads?from=2026-01-01&to=2026-12-31 */
export const Route = createFileRoute("/api/reports/$kind")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const session = await auth().api.getSession({ headers: request.headers });
        const u = session?.user as { role?: Role; active?: boolean } | undefined;
        if (!u || u.active === false || !["OWNER", "OFFICE", "ACCOUNTANT"].includes(u.role ?? "")) return new Response("Not allowed.", { status: 403 });
        const q = new URL(request.url).searchParams;
        const from = day(q.get("from"), new Date(Date.UTC(new Date().getFullYear(), 0, 1)));
        const to = day(q.get("to"), new Date());
        const range = { gte: from, lte: to };
        let body: string;
        switch (params.kind) {
          case "loads": {
            const rows = await db().load.findMany({
              where: { pickupDate: range },
              include: { broker: true, driver: true, truck: true },
              orderBy: { pickupDate: "asc" },
            });
            body = csv(
              ["Company load #", "Broker load #", "PO #", "Pickup date", "Delivery date", "Pickup city", "Pickup state", "Delivery city", "Delivery state", "Broker", "MC", "Driver", "Truck", "Booked by", "Rate", "Detention", "Extras", "Total", "Loaded mi", "Deadhead mi", "Rate/mile", "Status", "Invoiced", "Paid"],
              rows.map((l) => {
                const total = Number(l.rate) + Number(l.detention ?? 0) + Number(l.extras ?? 0);
                const miles = (l.loadedMiles ?? 0) + (l.deadheadMiles ?? 0);
                return [l.loadNumber, l.brokerLoadNumber, l.poNumber, l.pickupDate, l.deliveryDate, l.pickupCity, l.pickupState, l.deliveryCity, l.deliveryState, l.broker?.name, l.broker?.mc, l.driver?.name, l.truck?.unit, l.bookedBy, l.rate, l.detention, l.extras, total.toFixed(2), l.loadedMiles, l.deadheadMiles, miles ? (total / miles).toFixed(2) : "", l.status, l.invoicedOn, l.paidOn];
              }),
            );
            break;
          }
          case "settlements": {
            const rows = await db().settlement.findMany({ where: { periodEnd: range }, include: { driver: true }, orderBy: { periodEnd: "asc" } });
            body = csv(
              ["#", "Driver", "From", "To", "Pay date", "Status", "Gross", "Driver pay", "Deductions", "Net"],
              rows.map((s) => [`S-${s.number}`, s.driver.name, s.periodStart, s.periodEnd, s.payDate, s.status, s.gross, s.driverPay, s.deductions, s.net]),
            );
            break;
          }
          case "expenses": {
            const rows = await db().expense.findMany({ where: { date: range }, include: { truck: true, driver: true }, orderBy: { date: "asc" } });
            body = csv(["Date", "Category", "Vendor", "Amount", "Truck", "Driver", "Notes"], rows.map((e) => [e.date, e.category, e.vendor, e.amount, e.truck?.unit, e.driver?.name, e.notes]));
            break;
          }
          case "fuel": {
            const rows = await db().fuelPurchase.findMany({ where: { date: range }, include: { truck: true, driver: true }, orderBy: { date: "asc" } });
            body = csv(
              ["Date", "Truck", "Driver", "Station", "State", "Gallons", "Amount", "Odometer", "Reefer"],
              rows.map((f) => [f.date, f.truck?.unit, f.driver?.name, f.location, f.state, f.gallons, f.amount, f.odometer, f.reefer ? "yes" : "no"]),
            );
            break;
          }
          case "ifta": {
            // Gallons and dollars by state, from fuel purchases in the range (reefer fuel listed apart).
            const rows = await db().fuelPurchase.groupBy({ by: ["state", "reefer"], where: { date: range }, _sum: { gallons: true, amount: true }, _count: true });
            body = csv(
              ["State", "Fuel for", "Fill-ups", "Gallons", "Amount"],
              rows
                .sort((a, b) => (a.state ?? "zz").localeCompare(b.state ?? "zz") || Number(a.reefer) - Number(b.reefer))
                .map((r) => [r.state ?? "(no state — fix before filing)", r.reefer ? "Reefer" : "Truck", r._count, r._sum.gallons, r._sum.amount]),
            );
            break;
          }
          case "drivers": {
            // Pay per driver: loads picked up in the range, and statements ending in it.
            const [loads, stmts] = await Promise.all([
              db().load.groupBy({ by: ["driverId"], where: { pickupDate: range, status: { not: "CANCELLED" } }, _count: true, _sum: { rate: true, detention: true, extras: true, loadedMiles: true, deadheadMiles: true } }),
              db().settlement.groupBy({ by: ["driverId"], where: { periodEnd: range }, _sum: { driverPay: true, deductions: true, net: true }, _count: true }),
            ]);
            const drivers = await db().driver.findMany({ select: { id: true, name: true, type: true }, orderBy: { name: "asc" } });
            body = csv(
              ["Driver", "Type", "Loads", "Revenue", "Loaded mi", "Deadhead mi", "Revenue/mile", "Statements", "Driver pay", "Deductions", "Net paid"],
              drivers.flatMap((d) => {
                const l = loads.find((x) => x.driverId === d.id);
                const st = stmts.find((x) => x.driverId === d.id);
                if (!l && !st) return [];
                const rev = Number(l?._sum.rate ?? 0) + Number(l?._sum.detention ?? 0) + Number(l?._sum.extras ?? 0);
                const mi = (l?._sum.loadedMiles ?? 0) + (l?._sum.deadheadMiles ?? 0);
                return [[d.name, d.type === "COMPANY" ? "Company" : "Owner-operator", l?._count ?? 0, rev.toFixed(2), l?._sum.loadedMiles ?? 0, l?._sum.deadheadMiles ?? 0, mi ? (rev / mi).toFixed(2) : "", st?._count ?? 0, st?._sum.driverPay ?? 0, st?._sum.deductions ?? 0, st?._sum.net ?? 0]];
              }),
            );
            break;
          }
          case "brokers": {
            const [all, unpaid] = await Promise.all([
              db().load.groupBy({ by: ["brokerId"], where: { pickupDate: range, status: { not: "CANCELLED" } }, _count: true, _sum: { rate: true, detention: true, extras: true } }),
              db().load.groupBy({ by: ["brokerId"], where: { pickupDate: range, status: { in: ["DELIVERED", "INVOICED"] } }, _count: true, _sum: { rate: true, detention: true, extras: true } }),
            ]);
            const brokers = await db().broker.findMany({ where: { id: { in: all.map((a) => a.brokerId).filter((x): x is string => !!x) } }, select: { id: true, name: true, mc: true } });
            const total = (g?: { _sum: { rate: unknown; detention: unknown; extras: unknown } }) => (g ? Number(g._sum.rate ?? 0) + Number(g._sum.detention ?? 0) + Number(g._sum.extras ?? 0) : 0);
            body = csv(
              ["Broker", "MC", "Loads", "Revenue", "Average per load", "Not paid yet (loads)", "Not paid yet ($)"],
              all
                .map((a) => {
                  const b = brokers.find((x) => x.id === a.brokerId);
                  const u = unpaid.find((x) => x.brokerId === a.brokerId);
                  const rev = total(a);
                  return [b?.name ?? "(no broker)", b?.mc, a._count, rev.toFixed(2), (rev / a._count).toFixed(2), u?._count ?? 0, total(u).toFixed(2)] as unknown[];
                })
                .sort((x, y) => Number(y[3]) - Number(x[3])),
            );
            break;
          }
          default:
            return new Response("Unknown report.", { status: 404 });
        }
        // BOM so Excel reads names with accents correctly.
        return new Response(`\uFEFF${body}`, {
          headers: {
            "content-type": "text/csv; charset=utf-8",
            "content-disposition": `attachment; filename="mline-${params.kind}-${from.toISOString().slice(0, 10)}-to-${to.toISOString().slice(0, 10)}.csv"`,
            "cache-control": "private, no-store",
          },
        });
      },
    },
  },
});
