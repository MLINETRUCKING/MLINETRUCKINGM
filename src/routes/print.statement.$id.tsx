import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { mdy } from "@/lib/dates";
import { Printer } from "lucide-react";

import { Button } from "@/components/ui/button";
import { sessionQuery } from "@/features/auth/session.query";
import { statementReportFn } from "@/features/settlements/settlements.functions";

const reportQuery = (id: string) =>
  queryOptions({ queryKey: ["statement-report", id], queryFn: () => statementReportFn({ data: { id } }) });

/** Printable driver statement: summary, earnings and deductions, year to date. No app chrome. */
export const Route = createFileRoute("/print/statement/$id")({
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.ensureQueryData(sessionQuery());
    if (!user) throw redirect({ to: "/auth" });
  },
  loader: ({ context, params }) => context.queryClient.ensureQueryData(reportQuery(params.id)),
  // The title becomes the PDF file name when saving.
  head: ({ loaderData }) => ({
    meta: [{ title: loaderData ? `Settlement ${loaderData.driver.name} ${mdy(loaderData.periodStart)} to ${mdy(loaderData.periodEnd)}` : "Driver statement" }],
  }),
  component: StatementPrint,
});

const usd = (v: string, neg = false) => {
  const n = Number(v);
  const s = Math.abs(n).toLocaleString("en-US", { style: "currency", currency: "USD" });
  return neg && n !== 0 ? `-${s}` : n < 0 ? `-${s}` : s;
};
const us = (d: string | null) => (d ? `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(0, 4)}` : "");

function Block({ title, lines }: { title: string; lines: (string | null | undefined)[] }) {
  const shown = lines.filter(Boolean);
  return (
    <div>
      <div className="font-semibold">{title}</div>
      {shown.map((l, i) => (
        <div key={i} className="whitespace-pre-line">
          {l}
        </div>
      ))}
    </div>
  );
}

const th = "border-b border-black/60 py-1.5 pr-3 text-left font-semibold";
const td = "py-1.5 pr-3 align-top";

function StatementPrint() {
  const { id } = Route.useParams();
  const { data: r } = useSuspenseQuery(reportQuery(id));
  const today = new Date().toLocaleDateString("en-US");
  return (
    <div className="min-h-screen bg-white text-[13px] leading-snug text-black print:text-[10.5pt]">
      <div className="no-print sticky top-0 flex items-center justify-between border-b bg-white px-6 py-3">
        <span className="text-[13px] text-neutral-500">
          Statement #{r.number} · {mdy(r.periodStart)} to {mdy(r.periodEnd)}
          {r.status === "DRAFT" ? " · draft" : ""}
        </span>
        <Button onClick={() => window.print()} className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
          <Printer className="size-4" /> Print / save PDF
        </Button>
      </div>

      <main className="mx-auto max-w-[8.5in] px-8 py-8 print:max-w-none print:p-0">
        {/* 1. Summary */}
        <section>
          <h1 className="text-[22px] font-semibold">Driver Settlement For {r.driver.name}</h1>
          <p className="mt-1 text-neutral-600">
            Pay period {us(r.periodStart)} to {us(r.periodEnd)} · Statement #{r.number}
          </p>
          <div className="mt-5 grid grid-cols-2 gap-8">
            <Block
              title="Company"
              lines={[
                r.company?.name ?? "Add your company name in Settings",
                r.company?.address,
                r.company?.phone,
                r.company?.email,
                [r.company?.mc ? `MC ${r.company.mc}` : null, r.company?.dot ? `USDOT ${r.company.dot}` : null].filter(Boolean).join(" · "),
              ]}
            />
            <Block title="Driver" lines={[r.driver.name, r.driver.address, r.driver.phone, r.driver.email]} />
          </div>
          <p className="mt-6 text-[20px] font-semibold">
            {r.status === "PAID"
              ? `Paid ${usd(r.summary.netPay)} On ${us(r.payDate)}`
              : `Net pay ${usd(r.summary.netPay)}${r.payDate ? `, to be paid ${us(r.payDate)}` : ""}`}
          </p>
          <table className="mt-3 w-full max-w-sm">
            <tbody>
              {(
                [
                  ["Gross Earnings", usd(r.summary.grossEarnings)],
                  ["Deductions", usd(r.summary.deductions, true)],
                  ["Net Earnings", usd(r.summary.netEarnings)],
                  ["Pay Advances", usd(r.summary.advances, true)],
                  ["Net Pay", usd(r.summary.netPay)],
                ] as const
              ).map(([k, v], i) => (
                <tr key={k} className={i === 4 ? "border-t border-black font-semibold" : ""}>
                  <td className={td}>{k}</td>
                  <td className={`${td} text-right tabular-nums`}>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* 2. Earnings and deductions */}
        <section className="mt-10 break-before-page print:mt-0">
          <h2 className="text-[17px] font-semibold">Earnings</h2>
          {r.loads.length === 0 ? <p className="mt-2 text-neutral-600">No loads on this statement.</p> : null}
          {r.loads.map((l) => (
            <table key={l.trip} className="mt-3 w-full break-inside-avoid">
              <thead>
                <tr>
                  <th className={th}>Trip</th>
                  <th className={th}>Date</th>
                  <th className={th}>From/To</th>
                  <th className={th}>Details</th>
                  <th className={`${th} text-right`}>Gross Revenue</th>
                  <th className={`${th} text-right`}>Driver Pay</th>
                  <th className={`${th} text-right`}>Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className={td}>
                    {l.trip}
                    {l.brokerLoad ? <div className="text-[11px] text-neutral-600">Broker #{l.brokerLoad}</div> : null}
                  </td>
                  <td className={`${td} whitespace-nowrap`}>{us(l.date)}</td>
                  <td className={td}>
                    {l.route}
                    {l.pickup || l.delivery ? (
                      <div className="mt-1 text-[11px] text-neutral-600">
                        Stops: {l.pickup || "—"} → {l.delivery || "—"}
                      </div>
                    ) : null}
                  </td>
                  <td className={td}>{l.details}</td>
                  <td className={`${td} text-right tabular-nums`}>{usd(l.grossRevenue)}</td>
                  <td className={`${td} text-right tabular-nums`}>{usd(l.driverPay)}</td>
                  <td className={`${td} text-right tabular-nums`}>{usd(l.driverPay)}</td>
                </tr>
                <tr>
                  <td className={td} colSpan={3} />
                  <td className={td}>Accessory Pay</td>
                  <td className={td} />
                  <td className={`${td} text-right tabular-nums`}>{usd(l.accessory)}</td>
                  <td className={`${td} text-right tabular-nums`}>{usd(l.accessory)}</td>
                </tr>
              </tbody>
            </table>
          ))}

          <table className="mt-5 w-full">
            <thead>
              <tr>
                <th className={th}>Date</th>
                <th className={th}>Memo (additions)</th>
                <th className={`${th} text-right`}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {r.additions.length === 0 ? (
                <tr>
                  <td className={`${td} text-neutral-500`} colSpan={3}>
                    None
                  </td>
                </tr>
              ) : (
                r.additions.map((a, i) => (
                  <tr key={i}>
                    <td className={td}>{us(a.date)}</td>
                    <td className={td}>{a.memo}</td>
                    <td className={`${td} text-right tabular-nums`}>{usd(a.amount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          <div className="mt-3 text-right">
            <div>
              Gross Earnings: <span className="font-semibold tabular-nums">{usd(r.summary.grossEarnings)}</span>
            </div>
            <div>
              Gross Revenue: <span className="font-semibold tabular-nums">{usd(r.grossRevenue)}</span>
            </div>
          </div>

          <h2 className="mt-8 text-[17px] font-semibold">Deductions</h2>
          <table className="mt-2 w-full">
            <thead>
              <tr>
                <th className={th}>Category</th>
                <th className={th}>Memo</th>
                <th className={`${th} text-right`}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {r.deductionLines.length === 0 ? (
                <tr>
                  <td className={`${td} text-neutral-500`} colSpan={3}>
                    None
                  </td>
                </tr>
              ) : (
                r.deductionLines.map((d, i) => (
                  <tr key={i} className="break-inside-avoid">
                    <td className={`${td} whitespace-nowrap`}>{d.category}</td>
                    <td className={td}>{d.memo}</td>
                    <td className={`${td} text-right tabular-nums`}>{usd(d.amount, true)}</td>
                  </tr>
                ))
              )}
              <tr className="border-t border-black font-semibold">
                <td className={td}>Subtotal</td>
                <td className={td} />
                <td className={`${td} text-right tabular-nums`}>{usd(r.deductionSubtotal, true)}</td>
              </tr>
            </tbody>
          </table>

          {r.advanceLines.length ? (
            <>
              <h2 className="mt-8 text-[17px] font-semibold">Pay Advances</h2>
              <table className="mt-2 w-full">
                <thead>
                  <tr>
                    <th className={th}>Category</th>
                    <th className={th}>Memo</th>
                    <th className={`${th} text-right`}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {r.advanceLines.map((d, i) => (
                    <tr key={i}>
                      <td className={`${td} whitespace-nowrap`}>{d.category}</td>
                      <td className={td}>{d.memo}</td>
                      <td className={`${td} text-right tabular-nums`}>{usd(d.amount, true)}</td>
                    </tr>
                  ))}
                  <tr className="border-t border-black font-semibold">
                    <td className={td}>Subtotal</td>
                    <td className={td} />
                    <td className={`${td} text-right tabular-nums`}>{usd(r.summary.advances, true)}</td>
                  </tr>
                </tbody>
              </table>
            </>
          ) : null}
        </section>

        {/* 3. Year to date */}
        <section className="mt-10 break-before-page print:mt-0">
          <h2 className="text-[17px] font-semibold">Year To Date ({r.ytd.year})</h2>
          <table className="mt-3 w-full max-w-xl">
            <tbody>
              <tr>
                <td className={`${td} font-semibold`}>Gross YTD Earnings</td>
                <td className={`${td} text-right tabular-nums`}>{usd(r.ytd.gross)}</td>
              </tr>
              <tr>
                <td className={`${td} pt-4 font-semibold`} colSpan={2}>
                  Deductions
                </td>
              </tr>
              {r.ytd.deductions.map((d) => (
                <tr key={d.category}>
                  <td className={td}>{d.category}</td>
                  <td className={`${td} text-right tabular-nums`}>{usd(d.amount, true)}</td>
                </tr>
              ))}
              <tr className="border-t border-black">
                <td className={td}>Total deductions</td>
                <td className={`${td} text-right tabular-nums`}>{usd(r.ytd.deductionTotal, true)}</td>
              </tr>
              <tr className="font-semibold">
                <td className={td}>Net YTD Earnings</td>
                <td className={`${td} text-right tabular-nums`}>{usd(r.ytd.net)}</td>
              </tr>
              {Number(r.ytd.advances) ? (
                <tr>
                  <td className={td}>Pay advances YTD</td>
                  <td className={`${td} text-right tabular-nums`}>{usd(r.ytd.advances, true)}</td>
                </tr>
              ) : null}
            </tbody>
          </table>
          <p className="mt-2 text-[11px] text-neutral-500">Counts approved and paid statements from January 1 through this period.</p>

          {r.notes ? (
            <>
              <h2 className="mt-8 text-[17px] font-semibold">Notes</h2>
              <p className="mt-1 whitespace-pre-line">{r.notes}</p>
            </>
          ) : null}
          <p className="mt-10 text-[11px] text-neutral-500">Generated by M-Line on {today}.</p>
        </section>
      </main>
    </div>
  );
}
