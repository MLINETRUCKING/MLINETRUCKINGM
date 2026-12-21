import { createFileRoute, Link } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { DateInput } from "@/components/ui/date-input";
import { useState } from "react";

import { PageTitle } from "@/components/layout/AppShell";

export const Route = createFileRoute("/_app/reports")({ component: Reports });

const REPORTS = [
  ["loads", "Loads", "Every load with broker, driver, truck, miles, rate and payment status."],
  ["settlements", "Settlements", "Driver statements with gross, pay, deductions and net."],
  ["expenses", "Expenses", "All expenses by category, truck and driver."],
  ["fuel", "Fuel", "Every fill-up with state, gallons and odometer, for IFTA."],
  ["ifta", "IFTA fuel by state", "Gallons and dollars bought in each state, truck and reefer apart."],
  ["drivers", "Driver summary", "Per driver: loads, revenue, miles, revenue per mile, pay, deductions and net."],
  ["brokers", "Broker summary", "Per broker: loads, revenue, average per load and what is still unpaid."],
] as const;

const inputCls = "rounded-[10px] border-0 bg-card px-3 py-2 text-[14px] outline-none focus:ring-2 focus:ring-ring";

function Reports() {
  const year = new Date().getFullYear();
  const [from, setFrom] = useState(`${year}-01-01`);
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const now = new Date();
  const m = now.getUTCMonth();
  const presets: [string, string, string][] = [
    ["This month", iso(new Date(Date.UTC(year, m, 1))), iso(now)],
    ["Last month", iso(new Date(Date.UTC(year, m - 1, 1))), iso(new Date(Date.UTC(year, m, 0)))],
    ["This quarter", iso(new Date(Date.UTC(year, m - (m % 3), 1))), iso(now)],
    ["This year", `${year}-01-01`, iso(now)],
    ["Last year", `${year - 1}-01-01`, `${year - 1}-12-31`],
  ];
  return (
    <>
      <PageTitle title="Reports" note="Download spreadsheets (CSV, opens in Excel) for any date range. Loads count by pickup date." />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="space-y-1">
          <span className="block text-[12px] text-muted-foreground">From</span>
          <DateInput  className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="space-y-1">
          <span className="block text-[12px] text-muted-foreground">To</span>
          <DateInput  className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <div className="flex flex-wrap gap-1 pb-1">
          {presets.map(([label, f, t]) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                setFrom(f);
                setTo(t);
              }}
              className={`rounded-full px-3 py-1 text-[12px] ${from === f && to === t ? "bg-foreground text-background" : "bg-card text-muted-foreground hover:bg-accent"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {REPORTS.map(([k, title, note]) => (
          <a key={k} href={`/api/reports/${k}?from=${from}&to=${to}`} className="flex min-h-[160px] flex-col justify-between rounded-[16px] bg-card p-5 hover:bg-secondary">
            <div className="flex items-start justify-between">
              <p className="text-[15px]">{title}</p>
              <span className="icon-btn">
                <Download className="size-4" strokeWidth={1.5} />
              </span>
            </div>
            <p className="text-[12px] text-muted-foreground">{note}</p>
          </a>
        ))}
      </div>
      <p className="mt-6 text-[13px] text-muted-foreground">
        For profit and loss, cost per mile and IFTA gallons by state, see{" "}
        <Link to="/money" search={{ tab: "overview", year }} className="underline">
          Money
        </Link>
        .
      </p>
    </>
  );
}
