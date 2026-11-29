import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader, SiteFooter, PageHeading } from "@/components/tms/Chrome";
import { MPG_TARGET, money } from "@/lib/tms/data";
import { computeIfta } from "@/lib/tms/ifta";
import { useTms } from "@/lib/tms/store";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({
    meta: [
      { title: "Reports & documents | M-LINE LINK OPERATION Operations Console" },
      {
        name: "description",
        content:
          "Profit and loss by the numbers: revenue, expenses, cost per mile, invoice aging, plus printable invoices, settlements, and IFTA worksheets.",
      },
      {
        property: "og:title",
        content: "Reports & documents | M-LINE LINK OPERATION Operations Console",
      },
      {
        property: "og:description",
        content: "Revenue, expenses, invoice aging, and print-ready invoices and settlements.",
      },
    ],
  }),
  component: Reports,
});

function Reports() {
  const { state, resetAll } = useTms();
  const { loads, employees, expenses, ifta } = state;

  const revenue = loads.reduce((s, l) => s + l.rate, 0);
  const miles = loads.reduce((s, l) => s + l.miles, 0);
  const costs = expenses.reduce((s, x) => s + x.amount, 0);
  const net = revenue - costs;

  const billable = loads.filter((l) => l.status !== "Booked" && l.status !== "In transit");
  const outstanding = loads.filter((l) => l.invoiceStatus !== "Paid" && billable.includes(l));
  const notInvoiced = loads.filter(
    (l) => l.status === "Delivered" && (l.invoiceStatus ?? "Not invoiced") === "Not invoiced",
  );

  const quarters = Array.from(new Set(ifta.map((r) => r.quarter))).sort().reverse();

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <PageHeading
          title="Reports & documents"
          note="Print layouts are black-and-white friendly and sized for letter paper with 0.6in margins."
        />

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Revenue" value={money(revenue)} note={`${loads.length} loads`} />
          <Stat label="Expenses" value={money(costs)} note={`${expenses.length} entries`} />
          <Stat
            label="Net profit"
            value={money(net)}
            note={revenue ? `${Math.round((net / revenue) * 100)}% margin` : "—"}
          />
          <Stat
            label="Net per mile"
            value={miles ? money(net / miles) : "—"}
            note={`${miles.toLocaleString()} miles`}
          />
        </div>

        <section className="mt-8">
          <h2 className="label">Invoice aging</h2>
          <div className="panel mt-2 grid gap-0 sm:grid-cols-3">
            <Cell
              label="Awaiting invoice"
              value={money(notInvoiced.reduce((s, l) => s + l.rate, 0))}
              note={`${notInvoiced.length} delivered loads`}
            />
            <Cell
              label="Invoiced, unpaid"
              value={money(
                outstanding
                  .filter((l) => l.invoiceStatus === "Sent")
                  .reduce((s, l) => s + l.rate, 0),
              )}
              note={`${outstanding.filter((l) => l.invoiceStatus === "Sent").length} invoices`}
            />
            <Cell
              label="Collected"
              value={money(
                loads.filter((l) => l.invoiceStatus === "Paid").reduce((s, l) => s + l.rate, 0),
              )}
              note={`${loads.filter((l) => l.invoiceStatus === "Paid").length} paid`}
            />
          </div>
        </section>

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <section>
            <h2 className="label">Client invoices & receipts</h2>
            <ul className="panel mt-2 divide-y divide-border">
              {billable.map((l) => (
                <li key={l.id} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="flex-1 text-[13px]">
                    {l.client}
                    <span className="block text-[12px] text-muted-foreground">
                      {l.id} · {l.origin} → {l.destination} · {money(l.rate)} ·{" "}
                      {l.invoiceStatus ?? "Not invoiced"}
                    </span>
                  </span>
                  <Link
                    to="/print/invoice/$loadId"
                    params={{ loadId: l.id }}
                    className="rounded-sm border border-input px-2 py-1 text-[12px] hover:bg-muted"
                  >
                    Generate invoice
                  </Link>
                </li>
              ))}
              {billable.length === 0 ? (
                <li className="px-3 py-4 text-center text-[13px] text-muted-foreground">
                  Nothing billable yet — mark a load delivered on the dispatch board.
                </li>
              ) : null}
            </ul>
          </section>

          <section>
            <h2 className="label">Employee settlements & pay stubs</h2>
            <ul className="panel mt-2 divide-y divide-border">
              {employees.map((e) => (
                <li key={e.id} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="flex-1 text-[13px]">
                    {e.name}
                    <span className="block text-[12px] text-muted-foreground">
                      {e.role} · week ending 08/23/2026
                    </span>
                  </span>
                  <Link
                    to="/print/settlement/$employeeId"
                    params={{ employeeId: e.id }}
                    className="rounded-sm border border-input px-2 py-1 text-[12px] hover:bg-muted"
                  >
                    Generate settlement
                  </Link>
                </li>
              ))}
            </ul>

            <h2 className="label mt-6">IFTA worksheets</h2>
            <ul className="panel mt-2 divide-y divide-border">
              {quarters.map((q) => {
                const { totalMiles, netDue } = computeIfta(
                  ifta.filter((r) => r.quarter === q),
                  MPG_TARGET,
                );
                return (
                  <li key={q} className="flex items-center gap-3 px-3 py-2.5">
                    <span className="flex-1 text-[13px]">
                      {q}
                      <span className="block text-[12px] text-muted-foreground">
                        {totalMiles.toLocaleString()} miles ·{" "}
                        {netDue < 0 ? `${money(Math.abs(netDue))} credit` : `${money(netDue)} due`}
                      </span>
                    </span>
                    <Link
                      to="/print/ifta/$quarter"
                      params={{ quarter: q }}
                      className="rounded-sm border border-input px-2 py-1 text-[12px] hover:bg-muted"
                    >
                      Print worksheet
                    </Link>
                  </li>
                );
              })}
              {quarters.length === 0 ? (
                <li className="px-3 py-4 text-center text-[13px] text-muted-foreground">
                  No IFTA lines recorded yet.
                </li>
              ) : null}
            </ul>
          </section>
        </div>

        <section className="mt-10 border-t border-border pt-4">
          <h2 className="label">Data</h2>
          <p className="mt-1 text-[12px] text-muted-foreground">
            Records are saved in this browser only. Clearing browser data or using another device
            starts from the sample set.
          </p>
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Reset all records back to the sample data?")) resetAll();
            }}
            className="mt-2 rounded-sm border border-input px-3 py-1.5 text-[13px] hover:bg-muted"
          >
            Reset to sample data
          </button>
        </section>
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

function Cell({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="border-b border-border px-4 py-3 last:border-0 sm:border-b-0 sm:border-r sm:last:border-r-0">
      <p className="label">{label}</p>
      <p className="num mt-1 text-xl font-medium">{value}</p>
      <p className="mt-0.5 text-[12px] text-muted-foreground">{note}</p>
    </div>
  );
}
