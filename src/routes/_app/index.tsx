import { createFileRoute } from "@tanstack/react-router";
import { Maximize2 } from "lucide-react";

import { PageTitle } from "@/components/layout/AppShell";

export const Route = createFileRoute("/_app/")({ component: Dashboard });

const STATS = [
  { label: "Drivers not cleared", value: "—", note: "Phase 2" },
  { label: "Expiring in 30 days", value: "—", note: "Phase 2" },
  { label: "Overdue invoices", value: "—", note: "Phase 5" },
];

function Dashboard() {
  const { user } = Route.useRouteContext();
  return (
    <>
      <PageTitle title={`Good day, ${user.name?.split(" ")[0] || "there"}`} />
      <div className="grid gap-3 lg:grid-cols-[1.1fr_2fr]">
        <section className="glow flex min-h-[300px] flex-col justify-between rounded-[16px] bg-card p-6">
          <p className="text-[15px]">This week</p>
          <div>
            <p className="display text-[64px] leading-none">—</p>
            <p className="mt-2 flex items-center gap-2 text-[12px] text-muted-foreground">
              <span className="size-1.5 rounded-full bg-primary" /> Loads delivered · arrives in phase 3
            </p>
          </div>
        </section>
        <div className="grid gap-3 sm:grid-cols-3">
          {STATS.map((s) => (
            <section key={s.label} className="flex min-h-[150px] flex-col justify-between rounded-[16px] bg-card p-5">
              <div className="flex items-start justify-between">
                <p className="text-[15px]">{s.label}</p>
                <span className="icon-btn">
                  <Maximize2 className="size-3.5" strokeWidth={1.5} />
                </span>
              </div>
              <div>
                <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span className="size-1.5 rounded-full bg-primary" /> {s.note}
                </p>
                <p className="display mt-1 text-[40px] leading-none">{s.value}</p>
              </div>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
