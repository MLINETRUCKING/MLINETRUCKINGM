import { createFileRoute, Link } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { useState } from "react";

import { PageTitle } from "@/components/layout/AppShell";

export const Route = createFileRoute("/_app/reports")({ component: Reports });

const REPORTS = [
  ["loads", "Loads", "Every load with broker, driver, truck, miles, rate and payment status."],
  ["settlements", "Settlements", "Driver statements with gross, pay, deductions and net."],
  ["expenses", "Expenses", "All expenses by category, truck and driver."],
  ["fuel", "Fuel", "Every fill-up with state, gallons and odometer, for IFTA."],
] as const;

const inputCls = "rounded-[10px] border-0 bg-card px-3 py-2 text-[14px] outline-none focus:ring-2 focus:ring-ring";

function Reports() {
  const year = new Date().getFullYear();
  const [from, setFrom] = useState(`${year}-01-01`);
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  return (
    <>
      <PageTitle title="Reports" note="Download spreadsheets (CSV, opens in Excel) for any date range." />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="space-y-1">
          <span className="block text-[12px] text-muted-foreground">From</span>
          <input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="space-y-1">
          <span className="block text-[12px] text-muted-foreground">To</span>
          <input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
