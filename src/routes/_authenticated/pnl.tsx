import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader, SiteFooter, PageHeading } from "@/components/tms/Chrome";
import { selectClass } from "@/components/tms/RecordForm";
import { useContainerWidth } from "@/hooks/use-container-width";
import { money, type DriverType, type Load } from "@/lib/tms/data";
import {
  addDays,
  computeSettlement,
  currentMonday,
  driverTypeOf,
  loadDriverPay,
  loadGross,
  mondayOf,
  settlementWeek,
} from "@/lib/tms/pay";
import { useTms } from "@/lib/tms/store";

export const Route = createFileRoute("/_authenticated/pnl")({
  head: () => ({
    meta: [
      { title: "Profit & loss | M-LINE LINK OPERATION Operations Console" },
      {
        name: "description",
        content:
          "Profit and loss by company driver or owner operator, rolled up by load, truck, driver, and pay period, net of driver pay, fuel, tolls, and truck costs.",
      },
      { property: "og:title", content: "Profit & loss | M-LINE LINK OPERATION" },
      {
        property: "og:description",
        content: "Margin by load, truck, driver, and period for company drivers and owner operators.",
      },
    ],
  }),
  component: Pnl,
});

type Group = "driver" | "truck" | "period";

function Pnl() {
  const { state } = useTms();
  const { loads, employees, trucks, expenses, settlements } = state;
  const { ref, wide, mid } = useContainerWidth<HTMLDivElement>();

  const [type, setType] = useState<"" | DriverType>("");
  const [driverName, setDriverName] = useState("");
  const [truckId, setTruckId] = useState("");
  const [group, setGroup] = useState<Group>("driver");
  const [from, setFrom] = useState(() => addDays(currentMonday(), -56));
  const [to, setTo] = useState(() => addDays(currentMonday(), 6));

  const rows = useMemo(() => {
    const empByName = new Map(employees.map((e) => [e.name, e]));
    return loads
      .filter((l) => {
        if (!l.delivery || l.delivery < from || l.delivery > to) return false;
        const emp = empByName.get(l.driver);
        if (type && (!emp || driverTypeOf(emp) !== type)) return false;
        if (driverName && l.driver !== driverName) return false;
        if (truckId && (l.truckId ?? "") !== truckId) return false;
        return true;
      })
      .map((l: Load) => {
        const emp = empByName.get(l.driver);
        const gross = loadGross(l);
        const pay = emp ? loadDriverPay(emp, l) : 0;
        const kind = emp ? driverTypeOf(emp) : "Company driver";
        const loadCosts = expenses.filter((x) => x.loadId === l.id);
        const fuel = loadCosts.filter((x) => x.category === "Fuel").reduce((s, x) => s + x.amount, 0);
        const tolls = loadCosts.filter((x) => x.category === "Tolls").reduce((s, x) => s + x.amount, 0);
        const truckCosts = loadCosts
          .filter((x) => ["Repairs", "Insurance", "Permits", "Other"].includes(x.category))
          .reduce((s, x) => s + x.amount, 0);
        // Company driver: the load's gross less driver pay and direct costs.
        // Owner operator: only the company's percentage is revenue.
        const revenue = kind === "Owner operator" ? gross - pay : gross;
        const net =
          kind === "Owner operator" ? revenue : revenue - pay - fuel - tolls - truckCosts;
        return {
          load: l,
          kind,
          gross,
          pay,
          fuel,
          tolls,
          truckCosts,
          revenue,
          net,
          period: settlementWeek(l) || mondayOf(l.delivery),
        };
      });
  }, [loads, employees, expenses, type, driverName, truckId, from, to]);

  /** Money you fronted for an owner operator and never took back through a settlement. */
  const unrecovered = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of employees) {
      if (driverTypeOf(e) !== "Owner operator") continue;
      const paidOut = expenses
        .filter((x) => (x.driver ?? "") === e.name && x.date >= from && x.date <= to)
        .reduce((s, x) => s + x.amount, 0);
      const recovered = settlements
        .filter((s) => s.employeeId === e.id && s.periodStart >= from && s.periodStart <= to)
        .reduce((sum, s) => {
          const t = computeSettlement(s, e, loads, expenses);
          return sum + t.deductionTotal;
        }, 0);
      map.set(e.name, Math.max(0, Math.round((paidOut - recovered) * 100) / 100));
    }
    return map;
  }, [employees, expenses, settlements, loads, from, to]);

  const totals = rows.reduce(
    (acc, r) => ({
      gross: acc.gross + r.gross,
      pay: acc.pay + r.pay,
      costs: acc.costs + r.fuel + r.tolls + r.truckCosts,
      revenue: acc.revenue + r.revenue,
      net: acc.net + r.net,
    }),
    { gross: 0, pay: 0, costs: 0, revenue: 0, net: 0 },
  );

  const unrecoveredTotal = [...unrecovered.entries()]
    .filter(([name]) => !driverName || name === driverName)
    .reduce((s, [, v]) => s + v, 0);

  const grouped = useMemo(() => {
    const map = new Map<string, { label: string; gross: number; net: number; loads: number }>();
    for (const r of rows) {
      const key =
        group === "driver"
          ? r.load.driver || "Unassigned"
          : group === "truck"
            ? r.load.truckId || "No truck"
            : r.period || "Unscheduled";
      const cur = map.get(key) ?? { label: key, gross: 0, net: 0, loads: 0 };
      cur.gross += r.gross;
      cur.net += r.net;
      cur.loads += 1;
      map.set(key, cur);
    }
    return [...map.values()].sort((a, b) => b.net - a.net);
  }, [rows, group]);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main ref={ref} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <PageHeading
          title="Profit & loss"
          note="Company drivers net the load gross less pay, fuel, tolls, and truck costs. Owner operators net your percentage, less anything you fronted and never recovered."
        />

        <section className="panel mt-4 px-3 py-3">
          <div className={`flex flex-wrap gap-2 ${mid ? "items-end" : "flex-col"}`}>
            <label className="text-[12px]">
              <span className="label block">Driver type</span>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as "" | DriverType)}
                className={`${selectClass} mt-1 min-w-[10rem]`}
              >
                <option value="">All drivers</option>
                <option value="Company driver">Company drivers</option>
                <option value="Owner operator">Owner operators</option>
              </select>
            </label>
            <label className="text-[12px]">
              <span className="label block">Driver</span>
              <select
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                className={`${selectClass} mt-1 min-w-[9rem]`}
              >
                <option value="">All</option>
                {employees
                  .filter((e) => !type || driverTypeOf(e) === type)
                  .map((e) => (
                    <option key={e.id} value={e.name}>
                      {e.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="text-[12px]">
              <span className="label block">Truck</span>
              <select
                value={truckId}
                onChange={(e) => setTruckId(e.target.value)}
                className={`${selectClass} mt-1 min-w-[8rem]`}
              >
                <option value="">All</option>
                {trucks.map((t) => (
                  <option key={t.id} value={t.id}>
                    Unit {t.unit}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[12px]">
              <span className="label block">Roll up by</span>
              <select
                value={group}
                onChange={(e) => setGroup(e.target.value as Group)}
                className={`${selectClass} mt-1 min-w-[8rem]`}
              >
                <option value="driver">Driver</option>
                <option value="truck">Truck</option>
                <option value="period">Pay period</option>
              </select>
            </label>
            <label className="text-[12px]">
              <span className="label block">From</span>
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className={`${selectClass} mt-1`}
              />
            </label>
            <label className="text-[12px]">
              <span className="label block">To</span>
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className={`${selectClass} mt-1`}
              />
            </label>
          </div>
        </section>

        <div className={`mt-4 grid gap-3 ${wide ? "grid-cols-4" : mid ? "grid-cols-2" : "grid-cols-1"}`}>
          <Stat label="Load gross" value={money(totals.gross)} note={`${rows.length} loads`} />
          <Stat label="Driver pay" value={money(totals.pay)} note="Percentage pay" />
          <Stat label="Fuel, tolls & truck" value={money(totals.costs)} note="Tagged to loads" />
          <Stat
            label="Net to company"
            value={money(totals.net - unrecoveredTotal)}
            note={
              unrecoveredTotal
                ? `${money(unrecoveredTotal)} fronted and not recovered`
                : "Nothing outstanding"
            }
          />
        </div>

        <section className="mt-6">
          <h2 className="label">
            By {group === "driver" ? "driver" : group === "truck" ? "truck" : "pay period"}
          </h2>
          <div className="panel mt-2 overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-border bg-subtle text-left">
                  <th className="px-3 py-2 font-medium">Group</th>
                  <th className="px-3 py-2 text-right font-medium">Loads</th>
                  <th className="px-3 py-2 text-right font-medium">Gross</th>
                  <th className="px-3 py-2 text-right font-medium">Net</th>
                  <th className="px-3 py-2 text-right font-medium">Margin</th>
                </tr>
              </thead>
              <tbody>
                {grouped.map((g) => (
                  <tr key={g.label} className="border-b border-border last:border-0">
                    <td className="px-3 py-2">{g.label}</td>
                    <td className="num px-3 py-2 text-right">{g.loads}</td>
                    <td className="num px-3 py-2 text-right">{money(g.gross)}</td>
                    <td className="num px-3 py-2 text-right">{money(g.net)}</td>
                    <td className="num px-3 py-2 text-right">
                      {g.gross ? `${Math.round((g.net / g.gross) * 100)}%` : "—"}
                    </td>
                  </tr>
                ))}
                {grouped.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                      No loads in this window.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-6">
          <h2 className="label">By load</h2>
          <div className="panel mt-2 overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-border bg-subtle text-left">
                  <th className="px-3 py-2 font-medium">Load</th>
                  <th className="px-3 py-2 font-medium">Driver</th>
                  <th className="px-3 py-2 font-medium">Truck</th>
                  <th className="px-3 py-2 text-right font-medium">Gross</th>
                  <th className="px-3 py-2 text-right font-medium">Driver pay</th>
                  <th className="px-3 py-2 text-right font-medium">Fuel</th>
                  <th className="px-3 py-2 text-right font-medium">Tolls</th>
                  <th className="px-3 py-2 text-right font-medium">Truck</th>
                  <th className="px-3 py-2 text-right font-medium">Net</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.load.id} className="border-b border-border last:border-0">
                    <td className="px-3 py-2">
                      <span className="num font-semibold">{r.load.loadNumber || r.load.id}</span>
                      <span className="block text-[11px] text-muted-foreground">
                        {r.load.origin} → {r.load.destination} · {r.kind}
                      </span>
                    </td>
                    <td className="px-3 py-2">{r.load.driver || "—"}</td>
                    <td className="num px-3 py-2">{r.load.truckId || "—"}</td>
                    <td className="num px-3 py-2 text-right">{money(r.gross)}</td>
                    <td className="num px-3 py-2 text-right">{money(r.pay)}</td>
                    <td className="num px-3 py-2 text-right">{money(r.fuel)}</td>
                    <td className="num px-3 py-2 text-right">{money(r.tolls)}</td>
                    <td className="num px-3 py-2 text-right">{money(r.truckCosts)}</td>
                    <td className="num px-3 py-2 text-right font-medium">{money(r.net)}</td>
                  </tr>
                ))}
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-3 py-6 text-center text-muted-foreground">
                      No loads match these filters.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>

        {unrecovered.size ? (
          <section className="mt-6">
            <h2 className="label">Owner operator balances</h2>
            <ul className="panel mt-2 divide-y divide-border text-[13px]">
              {[...unrecovered.entries()].map(([name, amt]) => (
                <li key={name} className="flex items-center gap-3 px-3 py-2">
                  <span className="flex-1">{name}</span>
                  <span className="num">
                    {amt ? `${money(amt)} fronted, not yet recovered` : "Settled up"}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
      <SiteFooter />
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="panel px-4 py-3">
      <p className="label">{label}</p>
      <p className="num mt-1 text-2xl font-medium">{value}</p>
      {note ? <p className="mt-0.5 text-[12px] text-muted-foreground">{note}</p> : null}
    </div>
  );
}
