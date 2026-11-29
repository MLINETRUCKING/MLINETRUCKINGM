import { createFileRoute, notFound } from "@tanstack/react-router";
import { PrintSheet, PrintToolbar, tdStyle, thStyle } from "@/components/tms/PrintDoc";
import { money } from "@/lib/tms/data";
import { useTms } from "@/lib/tms/store";

export const Route = createFileRoute("/_authenticated/print/ratecon/$loadId")({
  head: () => ({
    meta: [
      { title: "Rate confirmation | M-LINE LINK OPERATION" },
      {
        name: "description",
        content:
          "Print-ready rate confirmation agreement with broker load number, rate, miles, lane and signature lines, pre-filled from the load record.",
      },
      { property: "og:title", content: "Rate confirmation | M-LINE LINK OPERATION" },
      {
        property: "og:description",
        content: "Signable rate confirmation with broker load number, rate and miles pre-filled.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RateConDoc,
});

function RateConDoc() {
  const { loadId } = Route.useParams();
  const { state, settings } = useTms();
  const load = state.loads.find((l) => l.id === loadId);
  if (!load) throw notFound();
  const truck = state.trucks.find((t) => t.id === load.truckId);

  const linehaul = load.rate || 0;
  const fsc = load.fuelSurcharge || 0;
  const acc = load.accessorials || 0;
  const total = linehaul + fsc + acc;
  const perMile = load.miles ? total / load.miles : 0;

  return (
    <>
      <PrintToolbar backTo="/ratecon" backLabel="Back to rate confirmations" />
      <PrintSheet
        docTitle="Rate confirmation"
        docMeta={[
          { label: "Company load #", value: load.loadNumber || load.id },
          { label: "Broker load #", value: load.brokerLoadNumber || "—" },
          { label: "Date", value: new Date().toISOString().slice(0, 10) },
          { label: "Payment terms", value: settings.defaultTerms || "Net 30" },
        ]}
      >
        <section className="mt-5 grid grid-cols-2 gap-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Broker / shipper</p>
            <p className="mt-1 font-medium">{load.brokerName || load.client || "—"}</p>
            {load.brokerMc ? <p>MC {load.brokerMc}</p> : null}
            {load.brokerLoadNumber ? <p>Load #{load.brokerLoadNumber}</p> : null}
            {load.poNumber ? <p>PO {load.poNumber}</p> : null}
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Carrier</p>
            <p className="mt-1 font-medium">{settings.company.name || "M-LINE LINK OPERATION"}</p>
            {settings.company.address ? <p>{settings.company.address}</p> : null}
            {settings.company.phone ? <p>{settings.company.phone}</p> : null}
            {settings.company.email ? <p>{settings.company.email}</p> : null}
            {settings.company.mc ? <p>MC {settings.company.mc}</p> : null}
            {settings.company.dot ? <p>DOT {settings.company.dot}</p> : null}
          </div>
        </section>

        <h2 className="mt-6 text-[12px] font-semibold uppercase tracking-wide">Shipment</h2>
        <table className="mt-1 w-full">
          <thead>
            <tr>
              <th className={thStyle}>Pickup</th>
              <th className={thStyle}>Date</th>
              <th className={thStyle}>Delivery</th>
              <th className={thStyle}>Date</th>
              <th className={thStyle}>Miles</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={tdStyle}>{load.origin || "—"}</td>
              <td className={`${tdStyle} num`}>{load.pickup || "—"}</td>
              <td className={tdStyle}>{load.destination || "—"}</td>
              <td className={`${tdStyle} num`}>{load.delivery || "—"}</td>
              <td className={`${tdStyle} num`}>{load.miles || 0}</td>
            </tr>
          </tbody>
        </table>

        {(load.stops ?? []).length ? (
          <p className="mt-2 text-[12px]">
            Additional stops: {(load.stops ?? []).join(" · ")}
          </p>
        ) : null}

        <div className="mt-3 grid grid-cols-3 gap-6 text-[12px]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Commodity</p>
            <p className="mt-1">{load.commodity || "General freight"}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Weight</p>
            <p className="mt-1 num">{(load.weightLbs || 0).toLocaleString()} lbs</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Equipment</p>
            <p className="mt-1">
              {truck ? `Unit ${truck.unit}` : "Dry van"}
              {load.driver ? ` · ${load.driver}` : ""}
            </p>
          </div>
        </div>

        <h2 className="mt-6 text-[12px] font-semibold uppercase tracking-wide">Agreed rate</h2>
        <table className="mt-1 w-full">
          <thead>
            <tr>
              <th className={thStyle}>Charge</th>
              <th className={thStyle}>Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={tdStyle}>Line haul</td>
              <td className={`${tdStyle} num`}>{money(linehaul)}</td>
            </tr>
            {fsc ? (
              <tr>
                <td className={tdStyle}>Fuel surcharge</td>
                <td className={`${tdStyle} num`}>{money(fsc)}</td>
              </tr>
            ) : null}
            {acc ? (
              <tr>
                <td className={tdStyle}>
                  Accessorials{load.accessorialNote ? ` — ${load.accessorialNote}` : ""}
                </td>
                <td className={`${tdStyle} num`}>{money(acc)}</td>
              </tr>
            ) : null}
            <tr>
              <td className={`${tdStyle} font-semibold`}>Total rate</td>
              <td className={`${tdStyle} num font-semibold`}>{money(total)}</td>
            </tr>
            <tr>
              <td className={tdStyle}>Rate per mile</td>
              <td className={`${tdStyle} num`}>{money(perMile)}</td>
            </tr>
          </tbody>
        </table>

        <h2 className="mt-6 text-[12px] font-semibold uppercase tracking-wide">Terms</h2>
        <ol className="mt-1 list-decimal space-y-1 pl-4 text-[12px]">
          <li>
            Rate above is all-inclusive for the lane described. Detention, layover and other
            accessorial charges must be approved in writing before they are billed.
          </li>
          <li>
            Carrier will provide a signed bill of lading with the invoice. Payment terms are{" "}
            {settings.defaultTerms || "Net 30"} from receipt of a complete invoice packet.
          </li>
          <li>Double brokering or re-brokering of this load is not permitted.</li>
          <li>
            Carrier maintains active operating authority and the insurance coverage on file for the
            duration of this shipment.
          </li>
          {load.notes ? <li>{load.notes}</li> : null}
        </ol>

        <div className="mt-10 grid grid-cols-2 gap-10 text-[12px]">
          <div>
            <div className="border-t border-foreground/60 pt-1">Broker signature</div>
            <p className="mt-6 border-t border-foreground/60 pt-1">Printed name / date</p>
          </div>
          <div>
            <div className="border-t border-foreground/60 pt-1">Carrier signature</div>
            <p className="mt-6 border-t border-foreground/60 pt-1">Printed name / date</p>
          </div>
        </div>
      </PrintSheet>
    </>
  );
}
