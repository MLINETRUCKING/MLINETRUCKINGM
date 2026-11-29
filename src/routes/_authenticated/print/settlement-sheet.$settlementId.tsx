import { createFileRoute, notFound } from "@tanstack/react-router";
import { PrintSheet, PrintToolbar, tdStyle, thStyle } from "@/components/tms/PrintDoc";
import { money } from "@/lib/tms/data";
import { computeSettlement, driverTypeOf, payMathLabel, periodLabel } from "@/lib/tms/pay";
import { useTms } from "@/lib/tms/store";

export const Route = createFileRoute("/_authenticated/print/settlement-sheet/$settlementId")({
  head: () => ({
    meta: [
      { title: "Settlement sheet | M-LINE LINK OPERATION" },
      {
        name: "description",
        content:
          "Print-friendly driver settlement sheet listing every load, the rate, the pay math, each deduction line, and the net check amount.",
      },
      { property: "og:title", content: "Settlement sheet | M-LINE LINK OPERATION" },
      {
        property: "og:description",
        content: "Loads, pay math, deductions, and net check for one pay period.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettlementSheet,
});

function SettlementSheet() {
  const { settlementId } = Route.useParams();
  const { state } = useTms();
  const settlement = state.settlements.find((s) => s.id === settlementId);
  if (!settlement) throw notFound();
  const emp = state.employees.find((e) => e.id === settlement.employeeId);
  if (!emp) throw notFound();

  const t = computeSettlement(settlement, emp, state.loads, state.expenses);

  return (
    <>
      <PrintToolbar backTo="/settlements" backLabel="Back to settlements" />
      <PrintSheet
        docTitle="Settlement sheet"
        docMeta={[
          { label: "Settlement #", value: settlement.id },
          { label: "Pay period", value: periodLabel(settlement.periodStart, settlement.weeks) },
          { label: "Period close", value: settlement.periodEnd },
          { label: "Status", value: settlement.status },
        ]}
      >
        <section className="mt-5 grid grid-cols-2 gap-8">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Paid to</p>
            <p className="mt-1 font-medium">{emp.name}</p>
            <p>{driverTypeOf(emp)}</p>
            <p>
              Employee {emp.id}
              {emp.cdl ? ` · CDL ${emp.cdl}` : ""}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Pay basis</p>
            <p className="mt-1">{payMathLabel(emp)}</p>
            <p>Pay frequency: {emp.payFrequency ?? "Weekly"}</p>
            <p>
              {settlement.weeks} closed week{settlement.weeks > 1 ? "s" : ""}, Monday–Sunday
            </p>
          </div>
        </section>

        <h2 className="mt-6 text-[12px] font-semibold uppercase tracking-wide">Loads</h2>
        <table className="mt-1 w-full">
          <thead>
            <tr>
              <th className={thStyle}>Load</th>
              <th className={thStyle}>Lane</th>
              <th className={thStyle}>Delivered</th>
              <th className={`${thStyle} text-right`}>Rate</th>
              <th className={`${thStyle} text-right`}>FSC</th>
              <th className={`${thStyle} text-right`}>Pay base</th>
              <th className={`${thStyle} text-right`}>Driver pay</th>
            </tr>
          </thead>
          <tbody>
            {t.lines.map(({ load, base, pay }) => (
              <tr key={load.id}>
                <td className={`${tdStyle} num`}>
                  <span className="font-semibold">{load.loadNumber || load.id}</span>
                  {load.brokerLoadNumber ? (
                    <span className="block text-[11px]">Broker #{load.brokerLoadNumber}</span>
                  ) : null}
                </td>
                <td className={tdStyle}>
                  {load.origin} → {load.destination}
                  {load.brokerName ? <span className="block text-[11px]">{load.brokerName}</span> : null}
                </td>
                <td className={`${tdStyle} num`}>{load.delivery}</td>
                <td className={`${tdStyle} num text-right`}>{money(load.rate)}</td>
                <td className={`${tdStyle} num text-right`}>{money(load.fuelSurcharge || 0)}</td>
                <td className={`${tdStyle} num text-right`}>{money(base)}</td>
                <td className={`${tdStyle} num text-right`}>{money(pay)}</td>
              </tr>
            ))}
            {t.lines.length === 0 ? (
              <tr>
                <td className={tdStyle} colSpan={7}>
                  No loads in this pay period.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>

        <section className="mt-6 grid grid-cols-2 gap-10">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Deductions</p>
            <table className="mt-1 w-full">
              <tbody>
                {t.deductions.map((d) => (
                  <tr key={d.id}>
                    <td className="py-0.5">{d.label}</td>
                    <td className="num py-0.5 text-right">{money(d.amount)}</td>
                  </tr>
                ))}
                {t.deductions.length === 0 ? (
                  <tr>
                    <td className="py-0.5">No deductions this period</td>
                    <td className="num py-0.5 text-right">{money(0)}</td>
                  </tr>
                ) : null}
              </tbody>
            </table>

            {t.fuel.length ? (
              <>
                <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide">
                  Fuel transactions
                </p>
                <table className="mt-1 w-full text-[11px]">
                  <tbody>
                    {t.fuel.map((f) => (
                      <tr key={f.id}>
                        <td className="num py-0.5">{f.date}</td>
                        <td className="py-0.5">
                          {f.vendor || "Fuel"} {f.state} {f.truckId}
                        </td>
                        <td className="num py-0.5 text-right">{money(f.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : null}
          </div>

          <div>
            <table className="w-full">
              <tbody>
                <tr>
                  <td className="py-0.5">Load gross</td>
                  <td className="num py-0.5 text-right">{money(t.gross)}</td>
                </tr>
                <tr>
                  <td className="py-0.5">Pay base ({payMathLabel(emp)})</td>
                  <td className="num py-0.5 text-right">{money(t.base)}</td>
                </tr>
                <tr>
                  <td className="py-0.5">Driver pay</td>
                  <td className="num py-0.5 text-right">{money(t.driverPay)}</td>
                </tr>
                <tr>
                  <td className="py-0.5">Total deductions</td>
                  <td className="num py-0.5 text-right">({money(t.deductionTotal)})</td>
                </tr>
                <tr>
                  <td className="border-t border-foreground/70 py-1 font-semibold">Net check</td>
                  <td className="num border-t border-foreground/70 py-1 text-right font-semibold">
                    {money(t.net)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <div className="mt-10 grid grid-cols-2 gap-10 text-[12px]">
          <div className="border-t border-foreground/60 pt-1">Driver signature</div>
          <div className="border-t border-foreground/60 pt-1">Date</div>
        </div>
      </PrintSheet>
    </>
  );
}
