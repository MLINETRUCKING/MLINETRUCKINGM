import { createFileRoute } from "@tanstack/react-router";

import { PageTitle } from "@/components/layout/AppShell";

export const Route = createFileRoute("/_app/")({ component: Dashboard });

const CARDS = [
  { label: "Drivers not cleared", value: "—" },
  { label: "Expiring in 30 days", value: "—" },
  { label: "Overdue invoices", value: "—" },
  { label: "Deadhead this month", value: "—" },
];

function Dashboard() {
  const { user } = Route.useRouteContext();
  return (
    <>
      <PageTitle title={`Good day, ${user.name?.split(" ")[0] || "there"}`} note="The full dashboard arrives in phase 6." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {CARDS.map((c, i) => (
          <div key={c.label} className={`rounded-[20px] border border-border p-6 ${i === 0 ? "bg-highlight text-highlight-foreground" : "bg-card"}`}>
            <p className={i === 0 ? "text-[11px] font-semibold uppercase tracking-[0.09em]" : "label"}>{c.label}</p>
            <p className="display mt-4 text-[48px] leading-none">{c.value}</p>
          </div>
        ))}
      </div>
    </>
  );
}
