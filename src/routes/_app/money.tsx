import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { PageTitle } from "@/components/layout/AppShell";
import { RecordsPage } from "@/features/fleet/components/RecordsPage";
import { recordsQuery } from "@/features/fleet/fleet.query";
import { overviewFn, receivablesFn } from "@/features/money/money.functions";

const TABS = [
  ["overview", "Profit & loss"],
  ["receivables", "Receivables"],
  ["expense", "Expenses"],
  ["fuel", "Fuel"],
] as const;
type Tab = (typeof TABS)[number][0];

const overviewQuery = (year: number) => queryOptions({ queryKey: ["money", "overview", year], queryFn: () => overviewFn({ data: { year } }), staleTime: 60_000 });
const receivablesQuery = () => queryOptions({ queryKey: ["money", "receivables"], queryFn: () => receivablesFn(), staleTime: 60_000 });

export const Route = createFileRoute("/_app/money")({
  validateSearch: z.object({
    tab: z.enum(["overview", "receivables", "expense", "fuel"]).catch("overview"),
    year: z.number().int().catch(new Date().getFullYear()),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => {
    const q = context.queryClient;
    if (deps.tab === "overview") return q.ensureQueryData(overviewQuery(deps.year));
    if (deps.tab === "receivables") return q.ensureQueryData(receivablesQuery());
    return q.ensureQueryData(recordsQuery(deps.tab));
  },
  component: Money,
});

const usd = (v: number | null) => (v == null ? "—" : v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }));
const usd2 = (v: number | null) => (v == null ? "—" : v.toLocaleString("en-US", { style: "currency", currency: "USD" }));
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function Money() {
  const { tab, year } = Route.useSearch();
  const { user } = Route.useRouteContext();
  const tabs = (
    <div className="mb-4 flex flex-wrap gap-1.5">
      {TABS.map(([t, l]) => (
        <Link
          key={t}
          to="/money"
          search={{ tab: t as Tab, year }}
          className={`rounded-[10px] px-4 py-2 text-[12px] ${tab === t ? "bg-secondary text-foreground" : "bg-card text-muted-foreground"}`}
        >
          {l}
        </Link>
      ))}
    </div>
  );
  if (tab === "expense" || tab === "fuel") return <RecordsPage key={tab} entity={tab} role={user.role} tabs={tabs} />;
  return (
    <>
      <PageTitle title="Money" />
      {tabs}
      {tab === "overview" ? <Overview year={year} /> : <Receivables />}
    </>
  );
}

function Th({ children }: { children?: React.ReactNode }) {
  return <th className="label px-4 py-3 text-left font-normal">{children}</th>;
}
function Td({ children, strong }: { children: React.ReactNode; strong?: boolean }) {
  return <td className={`px-4 py-2.5 tabular-nums ${strong ? "font-medium" : ""}`}>{children}</td>;
}

function Overview({ year }: { year: number }) {
  const { data } = useSuspenseQuery(overviewQuery(year));
  const t = data.totals;
  const max = Math.max(1, ...data.months.map((m) => m.revenue));
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-[13px]">
        <Link to="/money" search={{ tab: "overview", year: year - 1 }} className="rounded-[10px] bg-card px-3 py-1.5">
          ←
        </Link>
        <span className="px-2">{year}</span>
        <Link to="/money" search={{ tab: "overview", year: year + 1 }} className="rounded-[10px] bg-card px-3 py-1.5">
          →
        </Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
        {(
          [
            ["Gross, all drivers", t.revenue, ""],
            ["Owner-operators' share", t.ooShare, `you keep ${usd(t.companyCut)}`],
            ["Company driver pay", t.driverPay, ""],
            ["Fuel", t.fuel, ""],
            ["Truck maintenance", t.maintenance, "repairs, PM, tires"],
            ["Other expenses", t.expenses, ""],
            ["Net income", t.profit, ""],
          ] as const
        ).map(([l, v, note], i) => (
          <div key={l} className={`rounded-[16px] p-5 ${i === 6 ? "glow bg-card" : "bg-card"}`}>
            <p className="text-[14px]">{l}</p>
            <p className={`display mt-4 text-[28px] leading-none ${i === 6 && v < 0 ? "text-destructive" : ""}`}>{usd(v)}</p>
            {note ? <p className="mt-2 text-[11px] text-muted-foreground">{note}</p> : null}
          </div>
        ))}
      </div>
      <p className="text-[12px] text-muted-foreground">
        Net income = gross − owner-operators' share (they keep 90% or 88%, you keep 10% or 12%) − company driver pay (approved statements) − fuel − truck maintenance − other expenses. Loads count by delivery date (pickup if missing).
      </p>

      <section className="rounded-[16px] bg-card p-5">
        <p className="mb-4 text-[15px]">Gross by month</p>
        <div className="flex h-40 items-end gap-2">
          {data.months.map((m) => (
            <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
              <div className="w-full rounded-t-[6px] bg-gradient-to-t from-primary/30 to-primary" style={{ height: `${(m.revenue / max) * 100}%` }} title={usd(m.revenue)} />
              <span className="text-[10px] text-muted-foreground">{MONTHS[m.month - 1]}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="overflow-x-auto rounded-[16px] bg-card p-2">
        <table className="w-full text-[13px]">
          <thead>
            <tr>
              <Th>Month</Th>
              <Th>Gross</Th>
              <Th>O/O share</Th>
              <Th>Your 10–12%</Th>
              <Th>Company driver pay</Th>
              <Th>Fuel</Th>
              <Th>Maintenance</Th>
              <Th>Other expenses</Th>
              <Th>Net income</Th>
            </tr>
          </thead>
          <tbody>
            {data.months.map((m) => (
              <tr key={m.month} className="border-t border-border/70">
                <Td>{MONTHS[m.month - 1]}</Td>
                <Td>{usd(m.revenue)}</Td>
                <Td>{usd(m.ooShare)}</Td>
                <Td>{usd(m.companyCut)}</Td>
                <Td>{usd(m.driverPay)}</Td>
                <Td>{usd(m.fuel)}</Td>
                <Td>{usd(m.maintenance)}</Td>
                <Td>{usd(m.expenses)}</Td>
                <Td strong>{usd(m.profit)}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="pt-4 text-[15px]">Per truck</p>
      <div className="overflow-x-auto rounded-[16px] bg-card p-2">
        <table className="w-full text-[13px]">
          <thead>
            <tr>
              <Th>Truck</Th>
              <Th>Revenue</Th>
              <Th>Maintenance</Th>
              <Th>Fuel + all costs</Th>
              <Th>Miles</Th>
              <Th>Revenue / mile</Th>
              <Th>Cost / mile</Th>
              <Th>Deadhead</Th>
            </tr>
          </thead>
          <tbody>
            {data.perTruck.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                  No truck activity this year.
                </td>
              </tr>
            ) : (
              data.perTruck.map((t) => (
                <tr key={t.unit} className="border-t border-border/70">
                  <Td>{t.unit}</Td>
                  <Td>{usd(t.revenue)}</Td>
                  <Td>{usd(t.maintenance)}</Td>
                  <Td>{usd(t.cost)}</Td>
                  <Td>{t.miles ? t.miles.toLocaleString() : "—"}</Td>
                  <Td>{usd2(t.revenuePerMile)}</Td>
                  <Td>{usd2(t.costPerMile)}</Td>
                  <Td>
                    <span className={(t.deadheadPct ?? 0) > 15 ? "text-destructive" : ""}>{t.deadheadPct == null ? "—" : `${t.deadheadPct}%`}</span>
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="text-[12px] text-muted-foreground">Deadhead over 15% is shown in red. Company driver pay isn't split per truck yet.</p>

      <p className="pt-4 text-[15px]">IFTA: fuel gallons by state</p>
      <div className="overflow-x-auto rounded-[16px] bg-card p-2">
        <table className="w-full text-[13px]">
          <thead>
            <tr>
              <Th>State</Th>
              <Th>Q1</Th>
              <Th>Q2</Th>
              <Th>Q3</Th>
              <Th>Q4</Th>
            </tr>
          </thead>
          <tbody>
            {data.ifta.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                  Add fuel purchases with a state to see IFTA gallons.
                </td>
              </tr>
            ) : (
              data.ifta.map((r) => (
                <tr key={r.state} className="border-t border-border/70">
                  <Td>{r.state}</Td>
                  {r.q.map((g, i) => (
                    <Td key={i}>{g ? g.toFixed(1) : "—"}</Td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="text-[12px] text-muted-foreground">Miles by state come from your ELD. Use them with these gallons for the quarterly return.</p>
    </div>
  );
}

function Receivables() {
  const { data } = useSuspenseQuery(receivablesQuery());
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-[16px] bg-card p-5">
          <p className="text-[14px]">Waiting to be paid</p>
          <p className="display mt-4 text-[32px] leading-none">{usd(data.total)}</p>
        </div>
        <div className={`rounded-[16px] p-5 ${data.overdue ? "bg-destructive/10" : "bg-card"}`}>
          <p className="text-[14px]">Over 30 days</p>
          <p className="display mt-4 text-[32px] leading-none">{usd(data.overdue)}</p>
        </div>
        <div className="glow rounded-[16px] bg-card p-5">
          <p className="text-[14px]">Delivered, not invoiced</p>
          <p className="display mt-4 text-[32px] leading-none">{data.notInvoiced}</p>
        </div>
      </div>
      <p className="pt-4 text-[15px]">By broker</p>
      <div className="overflow-x-auto rounded-[16px] bg-card p-2">
        <table className="w-full text-[13px]">
          <thead>
            <tr>
              <Th>Broker</Th>
              <Th>Loads</Th>
              <Th>Owed</Th>
              <Th>Over 30 days</Th>
            </tr>
          </thead>
          <tbody>
            {data.brokers.map((b) => (
              <tr key={b.broker} className="border-t border-border/70">
                <Td>{b.broker}</Td>
                <Td>{b.count}</Td>
                <Td>{usd2(b.amount)}</Td>
                <Td>
                  <span className={b.overdue ? "text-destructive" : ""}>{usd2(b.overdue)}</span>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="pt-4 text-[15px]">Open loads, oldest first</p>
      <div className="overflow-x-auto rounded-[16px] bg-card p-2">
        <table className="w-full text-[13px]">
          <thead>
            <tr>
              <Th>Load #</Th>
              <Th>Broker</Th>
              <Th>Status</Th>
              <Th>Invoiced</Th>
              <Th>Amount</Th>
              <Th>Age</Th>
            </tr>
          </thead>
          <tbody>
            {data.rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  Everything is paid.
                </td>
              </tr>
            ) : (
              data.rows.map((r) => (
                <tr key={r.id} className="border-t border-border/70">
                  <Td>{r.loadNumber}</Td>
                  <Td>{r.broker}</Td>
                  <Td>{r.status.toLowerCase()}</Td>
                  <Td>{r.invoicedOn ?? "—"}</Td>
                  <Td>{usd2(r.amount)}</Td>
                  <Td>
                    <span className={(r.age ?? 0) > 30 ? "rounded-full bg-destructive/15 px-2 py-0.5 text-destructive" : ""}>{r.age == null ? "—" : `${r.age} days`}</span>
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
