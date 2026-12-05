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
              where: { OR: [{ pickupDate: range }, { pickupDate: null, createdAt: range }] },
              include: { broker: true, driver: true, truck: true },
              orderBy: { pickupDate: "asc" },
            });
            body = csv(
              ["Load #", "PO #", "Pickup", "Delivery", "Broker", "MC", "Driver", "Truck", "Lane", "Rate", "Detention", "Extras", "Loaded mi", "Deadhead mi", "Status", "Invoiced", "Paid"],
              rows.map((l) => [l.loadNumber, l.poNumber, l.pickupDate, l.deliveryDate, l.broker?.name, l.broker?.mc, l.driver?.name, l.truck?.unit, l.lane, l.rate, l.detention, l.extras, l.loadedMiles, l.deadheadMiles, l.status, l.invoicedOn, l.paidOn]),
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
          default:
            return new Response("Unknown report.", { status: 404 });
        }
        return new Response(body, {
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
