import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";

import { PageTitle } from "@/components/layout/AppShell";
import { dueText, TONE } from "@/features/compliance/components/CompliancePage";
import { urgency } from "@/features/compliance/kinds";
import { dashboardFn } from "@/features/dashboard/dashboard.functions";

const dashboardQuery = () => queryOptions({ queryKey: ["dashboard"], queryFn: () => dashboardFn(), staleTime: 30_000 });

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(dashboardQuery()),
  component: Dashboard,
});

const usd = (v: number) => v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

function Card({ title, to, children, className = "" }: { title: string; to?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`flex flex-col justify-between rounded-[16px] bg-card p-5 ${className}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[15px]">{title}</p>
        {to ? (
          <Link to={to} className="icon-btn" aria-label={`Open ${title}`}>
            <ArrowUpRight className="size-4" strokeWidth={1.5} />
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function Dot({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
      <span className="size-1.5 rounded-full bg-primary" /> {children}
    </p>
  );
}

function Dashboard() {
  const { user } = Route.useRouteContext();
  const { data } = useSuspenseQuery(dashboardQuery());
  const c = data.compliance;
  const monthName = new Date().toLocaleString("en-US", { month: "long" });
  return (
    <>
      <PageTitle title={`Good day, ${user.name?.split(" ")[0] || "there"}`} />
      <div className="grid gap-3 lg:grid-cols-[1.1fr_1fr_1fr_1fr]">
        <Card title={`${monthName} revenue`} to="/money" className="glow min-h-[220px] lg:row-span-2">
          <div>
            <p className="display text-[64px] leading-none">{usd(data.month.revenue)}</p>
            <div className="mt-3 space-y-1">
              <Dot>{data.month.loads} loads</Dot>
              <Dot>{data.month.ratePerMile == null ? "— per mile" : `${data.month.ratePerMile.toLocaleString("en-US", { style: "currency", currency: "USD" })} per mile`}</Dot>
              <Dot>{data.month.deadheadPct == null ? "Deadhead —" : `Deadhead ${data.month.deadheadPct}%`}</Dot>
            </div>
          </div>
        </Card>
        <Card title="Active loads" to="/loads" className="min-h-[140px]">
          <p className="display text-[44px] leading-none">{data.activeLoads}</p>
        </Card>
        {data.receivables ? (
          <Card title="Owed to you" to="/money" className="min-h-[140px]">
            <div>
              <Dot>{usd(data.receivables.overdue)} over 30 days</Dot>
              <p className="display mt-1 text-[36px] leading-none">{usd(data.receivables.owed)}</p>
            </div>
          </Card>
        ) : null}
        {user.role !== "DRIVER" ? (
          <Card title="Statements to finish" to="/settlements" className="min-h-[140px]">
            <p className="display text-[44px] leading-none">{data.settlementsOpen}</p>
          </Card>
        ) : null}
        <Card title="Not cleared to drive" to="/compliance" className={`min-h-[140px] ${c.notCleared ? "bg-destructive/10" : ""}`}>
          <p className="display text-[44px] leading-none">{c.notCleared}</p>
        </Card>
        <Card title="Overdue items" to="/compliance" className="min-h-[140px]">
          <div>
            <Dot>
              {c.week} due this week · {c.month} this month
            </Dot>
            <p className="display mt-1 text-[44px] leading-none">{c.overdue}</p>
          </div>
        </Card>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <section className="rounded-[16px] bg-card p-5">
          <p className="text-[15px]">Latest loads</p>
          {data.recent.length === 0 ? (
            <p className="mt-4 text-[13px] text-muted-foreground">No loads yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border/70">
              {data.recent.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                  <span>
                    {l.loadNumber} <span className="text-muted-foreground">· {[l.lane, l.driver, l.broker].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {usd(l.rate)} <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-[11px]">{l.status.toLowerCase().replace("_", " ")}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-[16px] bg-card p-5">
          <p className="text-[15px]">Coming up</p>
          {c.next.length === 0 ? (
            <p className="mt-4 text-[13px] text-muted-foreground">Nothing due in the next 30 days.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border/70">
              {c.next.map((e) => (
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
    </>
  );
}
