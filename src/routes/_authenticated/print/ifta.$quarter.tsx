import { createFileRoute } from "@tanstack/react-router";
import { PrintSheet, PrintToolbar, tdStyle, thStyle } from "@/components/tms/PrintDoc";
import { MPG_TARGET, money } from "@/lib/tms/data";
import { computeIfta } from "@/lib/tms/ifta";
import { useTms } from "@/lib/tms/store";

export const Route = createFileRoute("/_authenticated/print/ifta/$quarter")({
  head: () => ({
    meta: [
      { title: "Printable IFTA worksheet | M-LINE LINK OPERATION" },
      {
        name: "description",
        content:
          "Print-friendly quarterly IFTA worksheet listing miles, taxable gallons, tax-paid gallons, and net tax due by jurisdiction.",
      },
      { property: "og:title", content: "Printable IFTA worksheet | M-LINE LINK OPERATION" },
      {
        property: "og:description",
        content: "Quarterly IFTA worksheet by jurisdiction with net tax due or credit.",
      },
    ],
  }),
  component: IftaDoc,
});

function IftaDoc() {
  const { quarter } = Route.useParams();
  const { state } = useTms();
  const rows = state.ifta.filter((r) => r.quarter === quarter);
  const { lines, totalMiles, totalGallons, fleetMpg, netDue } = computeIfta(rows, MPG_TARGET);

  return (
    <>
      <PrintToolbar backTo="/ifta" backLabel="Back to IFTA" />
      <PrintSheet
        docTitle="IFTA quarterly worksheet"
        docMeta={[
          { label: "Quarter", value: quarter },
          { label: "Fleet MPG", value: fleetMpg.toFixed(2) },
          { label: "Total miles", value: totalMiles.toLocaleString() },
        ]}
      >
        <table className="mt-6 w-full">
          <thead>
            <tr>
              <th className={thStyle}>Jurisdiction</th>
              <th className={`${thStyle} text-right`}>Miles</th>
              <th className={`${thStyle} text-right`}>Taxable gal</th>
              <th className={`${thStyle} text-right`}>Tax-paid gal</th>
              <th className={`${thStyle} text-right`}>Net gal</th>
              <th className={`${thStyle} text-right`}>Rate</th>
              <th className={`${thStyle} text-right`}>Tax due / (credit)</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}>
                <td className={`${tdStyle} num`}>{l.state}</td>
                <td className={`${tdStyle} num text-right`}>{l.miles.toLocaleString()}</td>
                <td className={`${tdStyle} num text-right`}>{l.taxable.toFixed(1)}</td>
                <td className={`${tdStyle} num text-right`}>{l.taxPaidGallons.toFixed(1)}</td>
                <td className={`${tdStyle} num text-right`}>
                  {(l.taxable - l.taxPaidGallons).toFixed(1)}
                </td>
                <td className={`${tdStyle} num text-right`}>${l.rate.toFixed(3)}</td>
                <td className={`${tdStyle} num text-right`}>
                  {l.net < 0 ? `(${money(Math.abs(l.net))})` : money(l.net)}
                </td>
              </tr>
            ))}
            {lines.length === 0 ? (
              <tr>
                <td className={tdStyle} colSpan={7}>
                  No jurisdiction lines recorded for {quarter}.
                </td>
              </tr>
            ) : null}
          </tbody>
          <tfoot>
            <tr>
              <td className="px-2 py-2 font-semibold">Total</td>
              <td className="num border-t border-foreground/70 px-2 py-2 text-right font-semibold">
                {totalMiles.toLocaleString()}
              </td>
              <td className="num border-t border-foreground/70 px-2 py-2 text-right font-semibold">
                {lines.reduce((s, l) => s + l.taxable, 0).toFixed(1)}
              </td>
              <td className="num border-t border-foreground/70 px-2 py-2 text-right font-semibold">
                {totalGallons.toFixed(1)}
              </td>
              <td colSpan={2} className="border-t border-foreground/70"></td>
              <td className="num border-t border-foreground/70 px-2 py-2 text-right font-semibold">
                {netDue < 0 ? `(${money(Math.abs(netDue))})` : money(netDue)}
              </td>
            </tr>
          </tfoot>
        </table>

        <section className="mt-6 text-[12px]">
          <p>
            Taxable gallons are computed as jurisdiction miles divided by fleet MPG. Verify rates
            against the current IFTA rate sheet before filing.
          </p>
          <div className="mt-8 grid grid-cols-2 gap-10">
            <div className="border-t border-foreground/60 pt-1">Prepared by</div>
            <div className="border-t border-foreground/60 pt-1">Date</div>
          </div>
        </section>
      </PrintSheet>
    </>
  );
}
