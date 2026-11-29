import { createFileRoute, notFound } from "@tanstack/react-router";
import { PrintSheet, PrintToolbar, tdStyle, thStyle } from "@/components/tms/PrintDoc";
import { money } from "@/lib/tms/data";
import { useTms } from "@/lib/tms/store";
import { previewNumber } from "@/lib/tms/settings";
import { errorsOf, validateReceipt, warningsOf } from "@/lib/tms/validate";
import { IssueList } from "@/components/tms/DocGuard";

export const Route = createFileRoute("/_authenticated/print/receipt/$loadId")({
  head: () => ({
    meta: [
      { title: "Payment receipt | M-LINE LINK OPERATION" },
      {
        name: "description",
        content:
          "Print-friendly payment receipt for a freight invoice, showing lane detail, amount paid, payment date, and remaining balance.",
      },
      { property: "og:title", content: "Payment receipt | M-LINE LINK OPERATION" },
      {
        property: "og:description",
        content: "Black-and-white friendly payment receipt for a settled freight invoice.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReceiptDoc,
});

function ReceiptDoc() {
  const { loadId } = Route.useParams();
  const { state, settings } = useTms();
  const load = state.loads.find((l) => l.id === loadId);
  if (!load) throw notFound();
  const client = state.clients.find((c) => c.name === load.client);
  const paid = load.invoiceStatus === "Paid";
  const terms = client?.terms || settings.defaultTerms;
  const receiptNo = load.receiptNumber || previewNumber(settings, "receipt");
  const invoiceNo = load.invoiceNumber || previewNumber(settings, "invoice");
  const problems = (() => {
    const issues = validateReceipt(load, client, settings);
    return [...errorsOf(issues), ...warningsOf(issues)];
  })();

  return (
    <>
      <PrintToolbar backTo="/clients" backLabel="Back to clients" />
      {problems.length ? (
        <div className="no-print mx-auto max-w-3xl border-b border-border bg-card px-4 py-3">
          <p className="text-[12px] font-medium">Review before issuing this document</p>
          <IssueList issues={problems} />
        </div>
      ) : null}
      <PrintSheet
        docTitle={paid ? "Payment receipt" : "Statement of account"}
        docMeta={[
          { label: "Receipt #", value: receiptNo },
          { label: "Invoice #", value: invoiceNo },
          { label: "Date", value: load.paidDate || load.invoiceDate || load.delivery },
          { label: "Status", value: load.invoiceStatus ?? "Not invoiced" },
        ]}
      >
        <section className="mt-5 grid grid-cols-2 gap-8">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Received from</p>
            <p className="mt-1 font-medium">{load.client}</p>
            {client ? (
              <>
                <p>Attn: {client.contact}</p>
                <p>{client.address}</p>
              </>
            ) : null}
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Shipment</p>
            <p className="mt-1">
              {load.origin} → {load.destination}
            </p>
            <p>
              Load {load.id} · {load.miles} mi · {load.commodity}
            </p>
            <p>Delivered {load.delivery}</p>
          </div>
        </section>

        <table className="mt-6 w-full">
          <thead>
            <tr>
              <th className={thStyle}>Description</th>
              <th className={`${thStyle} text-right`}>Invoiced</th>
              <th className={`${thStyle} text-right`}>Paid</th>
              <th className={`${thStyle} text-right`}>Balance</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={tdStyle}>
                Freight charges — invoice {invoiceNo}
              </td>
              <td className={`${tdStyle} num text-right`}>{money(load.rate)}</td>
              <td className={`${tdStyle} num text-right`}>{paid ? money(load.rate) : money(0)}</td>
              <td className={`${tdStyle} num text-right`}>{paid ? money(0) : money(load.rate)}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3} className="px-2 py-2 text-right font-semibold">
                {paid ? "Total received" : "Total outstanding"}
              </td>
              <td className="num border-t border-foreground/70 px-2 py-2 text-right font-semibold">
                {money(load.rate)}
              </td>
            </tr>
          </tfoot>
        </table>

        <section className="mt-6 text-[12px]">
          <p className="font-semibold">Notes</p>
          <p>
            {paid
              ? `Payment received in full on ${load.paidDate || load.delivery} under ${terms} terms. This receipt confirms the account for load ${load.id} is settled.`
              : `No payment has been recorded for this invoice. Terms ${terms}; please remit the balance shown above.`}
          </p>
          <div className="mt-8 grid grid-cols-2 gap-10">
            <div className="border-t border-foreground/60 pt-1">Received by</div>
            <div className="border-t border-foreground/60 pt-1">Date</div>
          </div>
        </section>
      </PrintSheet>
    </>
  );
}
