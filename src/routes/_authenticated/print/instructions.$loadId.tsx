import { createFileRoute, notFound } from "@tanstack/react-router";
import { PrintSheet, PrintToolbar, tdStyle, thStyle } from "@/components/tms/PrintDoc";
import { money } from "@/lib/tms/data";
import { useTms } from "@/lib/tms/store";

export const Route = createFileRoute("/_authenticated/print/instructions/$loadId")({
  head: () => ({
    meta: [
      { title: "Loading instructions | M-LINE LINK OPERATION" },
      {
        name: "description",
        content:
          "Print-friendly loading instructions with company and broker load numbers, broker name and MC, stops, assignment, and freight details.",
      },
      { property: "og:title", content: "Loading instructions | M-LINE LINK OPERATION" },
      {
        property: "og:description",
        content: "Driver loading instructions with load references, stops, and freight details.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: InstructionsDoc,
});

function InstructionsDoc() {
  const { loadId } = Route.useParams();
  const { state } = useTms();
  const load = state.loads.find((l) => l.id === loadId);
  if (!load) throw notFound();
  const truck = state.trucks.find((t) => t.id === load.truckId);

  const stops = [
    { type: "Pickup", location: load.origin, when: load.pickup },
    ...(load.stops ?? []).map((s) => ({ type: "Stop", location: s, when: "" })),
    { type: "Delivery", location: load.destination, when: load.delivery },
  ];

  return (
    <>
      <PrintToolbar backTo="/loads" backLabel="Back to dispatch" />
      <PrintSheet
        docTitle="Loading instructions"
        docMeta={[
          { label: "Company load #", value: load.loadNumber || load.id },
          { label: "Broker load #", value: load.brokerLoadNumber || "—" },
          { label: "Broker", value: load.brokerName || "—" },
          { label: "Broker MC", value: load.brokerMc || "—" },
        ]}
      >
        <section className="mt-5 grid grid-cols-3 gap-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Customer / broker</p>
            <p className="mt-1 font-medium">{load.client || "—"}</p>
            {load.brokerName ? <p>{load.brokerName}</p> : null}
            {load.brokerMc ? <p>MC {load.brokerMc}</p> : null}
            {load.poNumber ? <p>PO {load.poNumber}</p> : null}
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Assignment</p>
            <p className="mt-1">Driver: {load.driver || "Unassigned"}</p>
            <p>Truck: {truck ? `Unit ${truck.unit} (${truck.id})` : "Unassigned"}</p>
            <p>{load.miles} loaded miles</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Freight</p>
            <p className="mt-1">{load.commodity || "General freight"}</p>
            <p>{load.weightLbs.toLocaleString()} lbs</p>
            <p>
              Rate {money(load.rate)}
              {load.fuelSurcharge ? ` + FSC ${money(load.fuelSurcharge)}` : ""}
            </p>
          </div>
        </section>

        <h2 className="mt-6 text-[12px] font-semibold uppercase tracking-wide">Stops in order</h2>
        <table className="mt-1 w-full">
          <thead>
            <tr>
              <th className={thStyle}>Seq</th>
              <th className={thStyle}>Type</th>
              <th className={thStyle}>Location</th>
              <th className={thStyle}>Scheduled</th>
            </tr>
          </thead>
          <tbody>
            {stops.map((s, i) => (
              <tr key={`${s.type}-${i}`}>
                <td className={`${tdStyle} num`}>{i + 1}</td>
                <td className={tdStyle}>{s.type}</td>
                <td className={tdStyle}>{s.location || "—"}</td>
                <td className={`${tdStyle} num`}>{s.when || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2 className="mt-6 text-[12px] font-semibold uppercase tracking-wide">
          Dispatch instructions
        </h2>
        <p className="mt-1 whitespace-pre-wrap">
          {load.notes || "Call dispatch on arrival at each stop. Get signed BOL at delivery."}
        </p>
        {load.accessorialNote ? (
          <p className="mt-2">Accessorials: {load.accessorialNote}</p>
        ) : null}
        <p className="mt-2 text-[11px]">
          Rate confirmation on file: {load.rateCon ? load.rateCon.name : "not attached"}.
        </p>

        <div className="mt-10 grid grid-cols-2 gap-10 text-[12px]">
          <div className="border-t border-foreground/60 pt-1">Driver signature</div>
          <div className="border-t border-foreground/60 pt-1">Date</div>
        </div>
      </PrintSheet>
    </>
  );
}
