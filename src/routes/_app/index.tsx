import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";

import { PageTitle } from "@/components/layout/AppShell";
import { dueText, TONE } from "@/features/compliance/components/CompliancePage";
import { complianceSummaryQuery } from "@/features/compliance/compliance.query";
import { urgency } from "@/features/compliance/kinds";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(complianceSummaryQuery()),
  component: Dashboard,
});

function Dashboard() {
  const { user } = Route.useRouteContext();
  const { data } = useSuspenseQuery(complianceSummaryQuery());
  const stats = [
    { label: "Overdue", value: data.overdue, hot: data.overdue > 0 },
    { label: "Due in 7 days", value: data.week, hot: false },
    { label: "Due in 30 days", value: data.month, hot: false },
  ];
  return (
    <>
      <PageTitle title={`Good day, ${user.name?.split(" ")[0] || "there"}`} />
      <div className="grid gap-3 lg:grid-cols-[1.1fr_2fr]">
        <section className={`flex min-h-[300px] flex-col justify-between rounded-[16px] bg-card p-6 ${data.notCleared ? "glow" : ""}`}>
          <div className="flex items-start justify-between">
            <p className="text-[15px]">Drivers not cleared</p>
            <Link to="/compliance" className="icon-btn" aria-label="Open compliance">
              <ArrowUpRight className="size-4" strokeWidth={1.5} />
            </Link>
          </div>
          <div>
            <p className="display text-[72px] leading-none">{data.notCleared}</p>
            <p className="mt-2 flex items-center gap-2 text-[12px] text-muted-foreground">
              <span className="size-1.5 rounded-full bg-primary" /> {data.notCleared ? "Something has expired. Check before dispatching." : "Everyone is clear to drive."}
            </p>
          </div>
        </section>
        <div className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-3">
            {stats.map((s) => (
              <Link key={s.label} to="/compliance" className={`flex min-h-[140px] flex-col justify-between rounded-[16px] p-5 ${s.hot ? "bg-destructive/10" : "bg-card"}`}>
                <p className="text-[15px]">{s.label}</p>
                <p className="display text-[44px] leading-none">{s.value}</p>
              </Link>
            ))}
          </div>
          <section className="rounded-[16px] bg-card p-5">
            <p className="text-[15px]">Coming up</p>
            {data.next.length === 0 ? (
              <p className="mt-4 text-[13px] text-muted-foreground">Nothing due in the next 30 days.</p>
            ) : (
              <ul className="mt-3 divide-y divide-border/70">
                {data.next.map((e) => (
                  <li key={e.key} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                    <span>
                      {e.subjectName} <span className="text-muted-foreground">· {e.label}</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 ${TONE[urgency(e.days)]}`}>{dueText(e.days)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
