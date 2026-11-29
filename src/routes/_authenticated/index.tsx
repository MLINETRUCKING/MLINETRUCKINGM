import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader, SiteFooter } from "@/components/tms/Chrome";
import { ACTIVITY, money, shortDate } from "@/lib/tms/data";
import { useTms } from "@/lib/tms/store";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({
    meta: [
      { title: "Dashboard | M-LINE LINK OPERATION Operations Console" },
      {
        name: "description",
        content:
          "Internal dispatch dashboard for M-LINE LINK OPERATION: active loads, upcoming deliveries, revenue and expense snapshot, maintenance alerts, and printable documents.",
      },
      { property: "og:title", content: "Dashboard | M-LINE LINK OPERATION Operations Console" },
      {
        property: "og:description",
        content:
          "Active loads, upcoming deliveries, profit snapshot, and printable invoices and settlements.",
      },
    ],
  }),
  component: Dashboard,
});

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="panel px-4 py-3">
      <p className="label">{label}</p>
      <p className="num mt-1 text-2xl font-medium">{value}</p>
      {note ? <p className="mt-0.5 text-[12px] text-muted-foreground">{note}</p> : null}
    </div>
  );
}

function Dashboard() {
  const { state, settings } = useTms();
  const { loads, expenses, trucks } = state;

  const active = loads.filter((l) => l.status === "In transit" || l.status === "Booked");
  const upcoming = [...active].sort((a, b) => a.delivery.localeCompare(b.delivery)).slice(0, 5);
  const openRevenue = active.reduce((s, l) => s + l.rate, 0);
  const unbilled = loads.filter(
    (l) => l.status === "Delivered" && (l.invoiceStatus ?? "Not invoiced") === "Not invoiced",
  );
  const miles = loads.reduce((s, l) => s + l.miles, 0);
  const revenue = loads.reduce((s, l) => s + l.rate, 0);
  const costs = expenses.reduce((s, x) => s + x.amount, 0);
  const receivable = loads
    .filter((l) => l.invoiceStatus === "Sent")
    .reduce((s, l) => s + l.rate, 0);
  const pmDue = trucks.filter(
    (t) => t.odometer - t.lastServiceMiles >= t.serviceIntervalMiles - 2000,
  );

  const quick = [
    { label: "Add Load", to: "/loads", desc: "Book a new run" },
    { label: "Log Expense", to: "/expenses", desc: "Fuel, tolls, repairs" },
    { label: "View Clients", to: "/clients", desc: "Accounts & terms" },
    { label: "View Employees", to: "/employees", desc: "Drivers & pay" },
    { label: "Trucks", to: "/trucks", desc: "Fleet & maintenance" },
    { label: "IFTA", to: "/ifta", desc: "Quarterly miles & fuel" },
    { label: "Generate Invoice", to: "/reports", desc: "Print-ready billing" },
    { label: "Reports", to: "/reports", desc: "Profit & aging" },
  ] as const;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {!settings.onboarded ? (
          <section className="panel mb-5 flex flex-wrap items-center gap-3 px-4 py-3">
            <span className="flex-1 text-[13px]">
              <span className="block font-medium">Finish setting up your company</span>
              <span className="block text-[12px] text-muted-foreground">
                Company details, currency and tax, and invoice/receipt numbering — about two
                minutes. Then import your records from CSV templates on the Backup page.
              </span>
            </span>
            <Link
              to="/setup"
              className="rounded-sm bg-primary px-3 py-1.5 text-[13px] font-medium text-primary-foreground"
            >
              Start setup
            </Link>
          </section>
        ) : null}

        <section aria-labelledby="welcome">
          <h1 id="welcome" className="text-lg font-semibold">
            {settings.company.owner
              ? `Good afternoon, ${settings.company.owner}`
              : "Dispatch overview"}
          </h1>

          <p className="mt-1 text-[13px] text-muted-foreground">
            {active.length} active loads, {unbilled.length} delivered awaiting invoice,{" "}
            {pmDue.length} units due for PM service.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Active loads" value={String(active.length)} note="Booked + in transit" />
            <Stat label="Open revenue" value={money(openRevenue)} note="Not yet invoiced" />
            <Stat label="Receivable" value={money(receivable)} note="Invoiced, unpaid" />
            <Stat
              label="Net per mile"
              value={miles ? money((revenue - costs) / miles) : "—"}
              note={`${miles.toLocaleString()} miles · ${money(costs)} costs`}
            />
          </div>
        </section>

        <section aria-labelledby="quick" className="mt-8">
          <h2 id="quick" className="label">
            Quick actions
          </h2>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {quick.map((q) => (
              <Link
                key={q.label}
                to={q.to}
                className="panel px-4 py-3 hover:border-input hover:bg-subtle"
              >
                <span className="block text-[14px] font-medium">{q.label}</span>
                <span className="block text-[12px] text-muted-foreground">{q.desc}</span>
              </Link>
            ))}
          </div>
        </section>

        <section aria-labelledby="upcoming" className="mt-8">
          <h2 id="upcoming" className="label">
            Upcoming deliveries
          </h2>
          <div className="panel mt-2 overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-border bg-subtle text-left">
                  <th className="px-3 py-2 font-medium">Load</th>
                  <th className="px-3 py-2 font-medium">Client</th>
                  <th className="px-3 py-2 font-medium">Lane</th>
                  <th className="px-3 py-2 text-right font-medium">Miles</th>
                  <th className="px-3 py-2 font-medium">Driver</th>
                  <th className="px-3 py-2 font-medium">Delivery</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {upcoming.map((l) => (
                  <tr key={l.id} className="border-b border-border last:border-0">
                    <td className="num px-3 py-2">{l.id}</td>
                    <td className="px-3 py-2">{l.client}</td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {l.origin} → {l.destination}
                    </td>
                    <td className="num px-3 py-2 text-right">{l.miles}</td>
                    <td className="px-3 py-2">{l.driver || "Unassigned"}</td>
                    <td className="px-3 py-2">{shortDate(l.delivery)}</td>
                    <td className="px-3 py-2 text-muted-foreground">{l.status}</td>
                  </tr>
                ))}
                {upcoming.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">
                      Nothing booked. Add a load from the dispatch board.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <section aria-labelledby="activity">
            <h2 id="activity" className="label">
              Recent activity
            </h2>
            <ul className="panel mt-2 divide-y divide-border">
              {ACTIVITY.map((a) => (
                <li key={a.id} className="flex gap-3 px-3 py-2.5">
                  <span className="label w-20 shrink-0 pt-0.5">{a.kind}</span>
                  <span className="flex-1 text-[13px]">{a.text}</span>
                  <span className="shrink-0 text-[12px] text-muted-foreground">{a.when}</span>
                </li>
              ))}
              {ACTIVITY.length === 0 ? (
                <li className="px-3 py-6 text-center text-[13px] text-muted-foreground">
                  No activity yet.
                </li>
              ) : null}
            </ul>

          </section>

          <section aria-labelledby="maint">
            <h2 id="maint" className="label">
              Maintenance & fleet
            </h2>
            <ul className="panel mt-2 divide-y divide-border">
              {trucks.map((t) => {
                const remaining = t.lastServiceMiles + t.serviceIntervalMiles - t.odometer;
                return (
                  <li key={t.id} className="flex items-center gap-3 px-3 py-2.5">
                    <span className="flex-1">
                      <span className="block text-[13px]">
                        Unit {t.unit} — {t.year} {t.make} {t.model}
                      </span>
                      <span className="block text-[12px] text-muted-foreground">
                        {t.odometer.toLocaleString()} mi · {t.status}
                      </span>
                    </span>
                    <span
                      className={`num shrink-0 text-[12px] ${remaining <= 2000 ? "font-semibold text-destructive" : "text-muted-foreground"}`}
                    >
                      {remaining <= 0
                        ? "PM overdue"
                        : `${remaining.toLocaleString()} mi to PM`}
                    </span>
                  </li>
                );
              })}
            </ul>
            <Link
              to="/trucks"
              className="mt-2 inline-block rounded-sm border border-input px-3 py-1.5 text-[13px] hover:bg-muted"
            >
              Open fleet records
            </Link>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
