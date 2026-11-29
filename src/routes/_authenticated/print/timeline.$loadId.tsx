import { createFileRoute, notFound } from "@tanstack/react-router";
import { PrintSheet, PrintToolbar, tdStyle, thStyle } from "@/components/tms/PrintDoc";
import { money, type Load } from "@/lib/tms/data";
import { useTms } from "@/lib/tms/store";

export const Route = createFileRoute("/_authenticated/print/timeline/$loadId")({
  head: () => ({
    meta: [
      { title: "Load timeline | M-LINE LINK OPERATION" },
      {
        name: "description",
        content:
          "Print-friendly load timeline with pickup and delivery stops, dispatch milestones, driver and truck assignments, and current invoice status.",
      },
      { property: "og:title", content: "Load timeline | M-LINE LINK OPERATION" },
      {
        property: "og:description",
        content: "Stops, milestones, assignments, and invoice status for a single load.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TimelineDoc,
});

const ORDER: Load["status"][] = ["Booked", "In transit", "Delivered", "Invoiced"];

function TimelineDoc() {
  const { loadId } = Route.useParams();
  const { state } = useTms();
  const load = state.loads.find((l) => l.id === loadId);
  if (!load) throw notFound();

  const client = state.clients.find((c) => c.name === load.client);
  const truck = state.trucks.find((t) => t.id === load.truckId);
  const reachedIndex = ORDER.indexOf(load.status);

  const milestones = [
    { label: "Load booked", when: load.pickup, detail: `Rate confirmed with ${load.client}` },
    {
      label: "Dispatched / in transit",
      when: load.pickup,
      detail: `${load.driver || "Unassigned driver"}${truck ? ` · Unit ${truck.unit}` : ""}`,
    },
    { label: "Delivered", when: load.delivery, detail: `${load.destination} — POD on file` },
    {
      label: "Invoiced",
      when: load.invoiceDate || "—",
      detail: `Invoice INV-${load.id.replace("L-", "")} · ${load.invoiceStatus ?? "Not invoiced"}`,
    },
  ];

  return (
    <>
      <PrintToolbar backTo="/loads" backLabel="Back to dispatch" />
      <PrintSheet
        docTitle="Load timeline"
        docMeta={[
          { label: "Load #", value: load.id },
          { label: "Status", value: load.status },
          { label: "Invoice", value: load.invoiceStatus ?? "Not invoiced" },
          { label: "Rate", value: money(load.rate) },
        ]}
      >
        <section className="mt-5 grid grid-cols-3 gap-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Customer</p>
            <p className="mt-1 font-medium">{load.client}</p>
            <p>{client?.contact || "—"}</p>
            <p>Terms {client?.terms ?? "Net 30"}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Assignment</p>
            <p className="mt-1">Driver: {load.driver || "Unassigned"}</p>
            <p>Truck: {truck ? `Unit ${truck.unit} (${truck.id})` : "Unassigned"}</p>
            <p>
              {load.miles} mi · {load.miles ? money(load.rate / load.miles) : "—"}/mi
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Freight</p>
            <p className="mt-1">{load.commodity || "General freight"}</p>
            <p>{load.weightLbs.toLocaleString()} lbs</p>
          </div>
        </section>

        <h2 className="mt-6 text-[12px] font-semibold uppercase tracking-wide">Stops</h2>
        <table className="mt-1 w-full">
          <thead>
            <tr>
              <th className={thStyle}>Seq</th>
              <th className={thStyle}>Type</th>
              <th className={thStyle}>Location</th>
              <th className={thStyle}>Scheduled</th>
              <th className={`${thStyle} text-right`}>Miles</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={`${tdStyle} num`}>1</td>
              <td className={tdStyle}>Pickup</td>
              <td className={tdStyle}>{load.origin}</td>
              <td className={`${tdStyle} num`}>{load.pickup}</td>
              <td className={`${tdStyle} num text-right`}>0</td>
            </tr>
            <tr>
              <td className={`${tdStyle} num`}>2</td>
              <td className={tdStyle}>Delivery</td>
              <td className={tdStyle}>{load.destination}</td>
              <td className={`${tdStyle} num`}>{load.delivery}</td>
              <td className={`${tdStyle} num text-right`}>{load.miles}</td>
            </tr>
          </tbody>
        </table>

        <h2 className="mt-6 text-[12px] font-semibold uppercase tracking-wide">Milestones</h2>
        <table className="mt-1 w-full">
          <thead>
            <tr>
              <th className={thStyle}>Milestone</th>
              <th className={thStyle}>Date</th>
              <th className={thStyle}>Detail</th>
              <th className={thStyle}>State</th>
            </tr>
          </thead>
          <tbody>
            {milestones.map((m, i) => (
              <tr key={m.label}>
                <td className={tdStyle}>{m.label}</td>
                <td className={`${tdStyle} num`}>{m.when}</td>
                <td className={tdStyle}>{m.detail}</td>
                <td className={tdStyle}>{i <= reachedIndex ? "Complete" : "Pending"}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <section className="mt-6 text-[12px]">
          <p className="font-semibold">Billing status</p>
          <p>
            Invoice INV-{load.id.replace("L-", "")} — {load.invoiceStatus ?? "Not invoiced"}
            {load.invoiceDate ? ` · sent ${load.invoiceDate}` : ""}
            {load.paidDate ? ` · paid ${load.paidDate}` : ""} · total {money(load.rate)}.
          </p>
          <div className="mt-8 grid grid-cols-2 gap-10">
            <div className="border-t border-foreground/60 pt-1">Dispatcher signature</div>
            <div className="border-t border-foreground/60 pt-1">Date</div>
          </div>
        </section>
      </PrintSheet>
    </>
  );
}
