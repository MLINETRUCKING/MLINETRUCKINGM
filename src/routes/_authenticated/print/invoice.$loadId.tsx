import { createFileRoute, notFound } from "@tanstack/react-router";
import { PrintSheet, PrintToolbar, tdStyle, thStyle } from "@/components/tms/PrintDoc";
import { money } from "@/lib/tms/data";
import { useTms } from "@/lib/tms/store";
import { previewNumber } from "@/lib/tms/settings";
import { errorsOf, validateInvoice, warningsOf } from "@/lib/tms/validate";
import { IssueList } from "@/components/tms/DocGuard";

export const Route = createFileRoute("/_authenticated/print/invoice/$loadId")({
  head: () => ({
    meta: [
      { title: "Printable invoice | M-LINE LINK OPERATION" },
      {
        name: "description",
        content:
          "Print-friendly freight invoice with lane detail, mileage, accessorials, payment terms, and remittance information.",
      },
      { property: "og:title", content: "Printable invoice | M-LINE LINK OPERATION" },
      {
        property: "og:description",
        content: "Print-friendly freight invoice with lane detail and remittance information.",
      },
    ],
  }),
  component: InvoiceDoc,
});

function InvoiceDoc() {
  const { loadId } = Route.useParams();
  const { state, settings } = useTms();
  const load = state.loads.find((l) => l.id === loadId);
  if (!load) throw notFound();
  const client = state.clients.find((c) => c.name === load.client);

  const fuel = Math.round(load.miles * settings.fuelSurchargePerMile * 100) / 100;
  const lineHaul = load.rate - fuel;
  const accessorials = load.accessorials ?? 0;
  const subtotal = load.rate + accessorials;
  const tax = Math.round(subtotal * (settings.taxRate / 100) * 100) / 100;
  const total = subtotal + tax;
  const terms = client?.terms || settings.defaultTerms;
  const invoiceNo = load.invoiceNumber || previewNumber(settings, "invoice");
  const issues = validateInvoice(load, client, settings);
  const problems = [...errorsOf(issues), ...warningsOf(issues)];

  return (
    <>
      <PrintToolbar backTo="/reports" backLabel="Back to reports" />
      {problems.length ? (
        <div className="no-print mx-auto max-w-3xl border-b border-border bg-card px-4 py-3">
          <p className="text-[12px] font-medium">Review before sending this invoice</p>
          <IssueList issues={problems} />
        </div>
      ) : null}
      <PrintSheet
        docTitle="Invoice"
        docMeta={[
          { label: "Invoice #", value: invoiceNo },
          { label: "Invoice date", value: load.invoiceDate || load.delivery },
          { label: "Terms", value: terms },
          { label: "Load #", value: load.id },
          ...(load.poNumber ? [{ label: "PO / ref", value: load.poNumber }] : []),
        ]}
      >
        <section className="mt-5 grid grid-cols-2 gap-8">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Bill to</p>
            <p className="mt-1 font-medium">{load.client}</p>
            {client ? (
              <>
                <p>Attn: {client.contact}</p>
                <p>{client.address}</p>
                <p>{client.email}</p>
              </>
            ) : null}
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Shipment</p>
            <p className="mt-1">Origin: {load.origin}</p>
            <p>Destination: {load.destination}</p>
            <p>
              Picked up {load.pickup} · Delivered {load.delivery}
            </p>
            <p>Driver: {load.driver || "—"}</p>
            {load.stops && load.stops.length ? <p>Stops: {load.stops.join(" · ")}</p> : null}
          </div>
        </section>

        <table className="mt-6 w-full">
          <thead>
            <tr>
              <th className={thStyle}>Description</th>
              <th className={`${thStyle} text-right`}>Qty</th>
              <th className={`${thStyle} text-right`}>Rate</th>
              <th className={`${thStyle} text-right`}>Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={tdStyle}>
                Line haul — {load.origin} to {load.destination}
                <span className="block text-[11px]">
                  {load.commodity} · {load.weightLbs.toLocaleString()} lbs
                </span>
              </td>
              <td className={`${tdStyle} num text-right`}>{load.miles} mi</td>
              <td className={`${tdStyle} num text-right`}>
                {money(lineHaul / load.miles)}
              </td>
              <td className={`${tdStyle} num text-right`}>{money(lineHaul)}</td>
            </tr>
            {fuel > 0 ? (
              <tr>
                <td className={tdStyle}>Fuel surcharge</td>
                <td className={`${tdStyle} num text-right`}>{load.miles} mi</td>
                <td className={`${tdStyle} num text-right`}>
                  {money(settings.fuelSurchargePerMile)}
                </td>
                <td className={`${tdStyle} num text-right`}>{money(fuel)}</td>
              </tr>
            ) : null}
            {accessorials > 0 ? (
              <tr>
                <td className={tdStyle}>
                  Accessorials
                  {load.accessorialNote ? (
                    <span className="block text-[11px]">{load.accessorialNote}</span>
                  ) : null}
                </td>
                <td className={`${tdStyle} num text-right`}>—</td>
                <td className={`${tdStyle} num text-right`}>—</td>
                <td className={`${tdStyle} num text-right`}>{money(accessorials)}</td>
              </tr>
            ) : null}
            {tax > 0 ? (
              <tr>
                <td className={tdStyle}>
                  {settings.taxLabel} ({settings.taxRate}%)
                </td>
                <td className={`${tdStyle} num text-right`}>—</td>
                <td className={`${tdStyle} num text-right`}>—</td>
                <td className={`${tdStyle} num text-right`}>{money(tax)}</td>
              </tr>
            ) : null}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3} className="px-2 py-2 text-right font-semibold">
                Total due
              </td>
              <td className="num border-t border-foreground/70 px-2 py-2 text-right font-semibold">
                {money(total)}
              </td>
            </tr>
          </tfoot>
        </table>

        <section className="mt-6 text-[12px]">
          <p className="font-semibold">Payment</p>
          <p>
            Payable to {settings.company.name || "our company"} under {terms} terms. Reference invoice number on remittance. Signed BOL
            and rate confirmation attached.
          </p>
          <div className="mt-8 grid grid-cols-2 gap-10">
            <div className="border-t border-foreground/60 pt-1">Authorized signature</div>
            <div className="border-t border-foreground/60 pt-1">Date</div>
          </div>
        </section>
      </PrintSheet>
    </>
  );
}
