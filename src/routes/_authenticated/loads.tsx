import { Fragment, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader, SiteFooter, PageHeading } from "@/components/tms/Chrome";
import { DownloadDocLink } from "@/components/tms/PrintDoc";
import {
  EditPanel,
  RowButton,
  fieldNum,
  selectClass,
  type FieldDef,
} from "@/components/tms/RecordForm";
import { NewLoadWizard } from "@/components/tms/NewLoadWizard";
import { DocDownload } from "@/components/tms/DocGuard";
import { LoadNumberCell, LoadRefsPanel } from "@/components/tms/LoadRefs";
import { StatusPipeline } from "@/components/tms/Pipeline";
import { money, shortDate, type Load, type LoadStatus } from "@/lib/tms/data";
import { today, useTms } from "@/lib/tms/store";

export const Route = createFileRoute("/_authenticated/loads")({
  head: () => ({
    meta: [
      { title: "Dispatch board | M-LINE LINK OPERATION Operations Console" },
      {
        name: "description",
        content:
          "Dispatch board for booked, in-transit, delivered, and invoiced loads with lanes, mileage, driver and truck assignment, rates, and invoice status.",
      },
      { property: "og:title", content: "Dispatch board | M-LINE LINK OPERATION Operations Console" },
      {
        property: "og:description",
        content: "Assign drivers and trucks, move loads through dispatch, and track invoicing.",
      },
    ],
  }),
  component: Loads,
});

const STATUSES: LoadStatus[] = ["Booked", "In transit", "Delivered", "Invoiced"];
const INVOICE_STATUSES = ["Not invoiced", "Sent", "Paid"] as const;

const loadFields = (
  clientNames: string[],
  driverNames: string[],
  truckIds: string[],
): FieldDef[] => [
  { name: "loadNumber", label: "Company load #" },
  { name: "brokerLoadNumber", label: "Broker load #" },
  { name: "brokerName", label: "Broker / shipper" },
  { name: "brokerMc", label: "Broker MC #" },
  { name: "client", label: "Client", type: "select", options: ["", ...clientNames] },
  { name: "origin", label: "Origin", required: true },
  { name: "destination", label: "Destination", required: true },
  { name: "miles", label: "Miles", type: "number" },
  { name: "pickup", label: "Pickup", type: "date" },
  { name: "delivery", label: "Delivery", type: "date" },
  { name: "driver", label: "Driver", type: "select", options: ["", ...driverNames] },
  { name: "truckId", label: "Truck", type: "select", options: ["", ...truckIds] },
  { name: "rate", label: "Line haul ($)", type: "number", step: "0.01" },
  { name: "fuelSurcharge", label: "Fuel surcharge ($)", type: "number", step: "0.01" },
  { name: "accessorials", label: "Accessorials ($)", type: "number", step: "0.01" },
  { name: "accessorialNote", label: "Accessorial note", span: 2 },
  { name: "commodity", label: "Commodity" },
  { name: "weightLbs", label: "Weight (lbs)", type: "number" },
  { name: "poNumber", label: "PO / reference" },
  { name: "status", label: "Status", type: "select", options: STATUSES },
  {
    name: "invoiceStatus",
    label: "Invoice status",
    type: "select",
    options: ["", ...INVOICE_STATUSES],
  },
  { name: "notes", label: "Notes", span: 3 },
];

function Loads() {
  const { state, add, update, remove, isOwner, member } = useTms();
  const { clients, employees, trucks } = state;
  const myName = (member?.employeeName ?? "").trim().toLowerCase();
  // Drivers only see the loads assigned to them.
  const loads = isOwner
    ? state.loads
    : state.loads.filter((l) => (l.driver ?? "").trim().toLowerCase() === myName);

  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [invoice, setInvoice] = useState("");
  const [client, setClient] = useState("");
  const [driver, setDriver] = useState("");
  const [truck, setTruck] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [dateField, setDateField] = useState<"pickup" | "delivery">("pickup");
  const [openRefs, setOpenRefs] = useState("");
  const [editing, setEditing] = useState("");

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return loads.filter((l) => {
      if (
        needle &&
        ![
          l.id,
          l.loadNumber ?? "",
          l.brokerLoadNumber ?? "",
          l.brokerName ?? "",
          l.brokerMc ?? "",
          l.client,
          l.origin,
          l.destination,
          l.commodity,
          l.driver,
          l.truckId ?? "",
        ]
          .join(" ")
          .toLowerCase()
          .includes(needle)
      )
        return false;
      if (status && l.status !== status) return false;
      if (invoice && (l.invoiceStatus ?? "Not invoiced") !== invoice) return false;
      if (client && l.client !== client) return false;
      if (driver && l.driver !== driver) return false;
      if (truck && (l.truckId ?? "") !== truck) return false;
      const d = dateField === "pickup" ? l.pickup : l.delivery;
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    });
  }, [loads, q, status, invoice, client, driver, truck, from, to, dateField]);

  const filtersOn = Boolean(
    q || status || invoice || client || driver || truck || from || to,
  );
  function clearFilters() {
    setQ("");
    setStatus("");
    setInvoice("");
    setClient("");
    setDriver("");
    setTruck("");
    setFrom("");
    setTo("");
  }

  const active = loads.filter((l) => l.status === "Booked" || l.status === "In transit");
  const openRevenue = active.reduce((s, l) => s + l.rate, 0);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <PageHeading
          title="Dispatch board"
          note={`${loads.length} loads on the board · ${active.length} active · ${money(openRevenue)} open revenue`}
        />

        {isOwner ? (
          <div className="mt-3">
            <NewLoadWizard />
          </div>
        ) : null}

        <StatusPipeline loads={loads} />

        <section className="panel mt-4 px-3 py-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex-1 min-w-[220px] text-[12px]">
              <span className="label block">Search</span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Load #, client, city, commodity, driver…"
                className="mt-1 w-full rounded-sm border border-input bg-card px-2 py-1.5 text-[13px] outline-none focus:border-ring"
              />
            </label>
            <label className="text-[12px]">
              <span className="label block">Status</span>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${selectClass} mt-1 min-w-[8rem]`}>
                <option value="">All</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="text-[12px]">
              <span className="label block">Invoice</span>
              <select value={invoice} onChange={(e) => setInvoice(e.target.value)} className={`${selectClass} mt-1 min-w-[8rem]`}>
                <option value="">All</option>
                {INVOICE_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="text-[12px]">
              <span className="label block">Client</span>
              <select value={client} onChange={(e) => setClient(e.target.value)} className={`${selectClass} mt-1 min-w-[9rem]`}>
                <option value="">All</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </label>
            <label className="text-[12px]">
              <span className="label block">Driver</span>
              <select value={driver} onChange={(e) => setDriver(e.target.value)} className={`${selectClass} mt-1 min-w-[8rem]`}>
                <option value="">All</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.name}>{e.name}</option>
                ))}
              </select>
            </label>
            <label className="text-[12px]">
              <span className="label block">Truck</span>
              <select value={truck} onChange={(e) => setTruck(e.target.value)} className={`${selectClass} mt-1 min-w-[7rem]`}>
                <option value="">All</option>
                {trucks.map((t) => (
                  <option key={t.id} value={t.id}>Unit {t.unit}</option>
                ))}
              </select>
            </label>
            <label className="text-[12px]">
              <span className="label block">Date window</span>
              <select
                value={dateField}
                onChange={(e) => setDateField(e.target.value as "pickup" | "delivery")}
                className={`${selectClass} mt-1 min-w-[7rem]`}
              >
                <option value="pickup">Pickup</option>
                <option value="delivery">Delivery</option>
              </select>
            </label>
            <label className="text-[12px]">
              <span className="label block">From</span>
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`${selectClass} mt-1`} />
            </label>
            <label className="text-[12px]">
              <span className="label block">To</span>
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={`${selectClass} mt-1`} />
            </label>
            <button
              type="button"
              onClick={clearFilters}
              disabled={!filtersOn}
              className="rounded-sm border border-input px-2.5 py-1.5 text-[12px] hover:bg-muted disabled:opacity-40"
            >
              Clear
            </button>
          </div>
          <p className="mt-2 text-[12px] text-muted-foreground">
            Showing {filtered.length} of {loads.length} loads
            {filtersOn ? " (filtered)" : ""}.
          </p>
        </section>

        <div className="panel mt-4 overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-border bg-subtle text-left">
                <th className="px-3 py-2 font-medium">Load</th>
                <th className="px-3 py-2 font-medium">Client</th>
                <th className="px-3 py-2 font-medium">Lane</th>
                <th className="px-3 py-2 text-right font-medium">Miles</th>
                <th className="px-3 py-2 text-right font-medium">$/mi</th>
                <th className="px-3 py-2 font-medium">Pickup</th>
                <th className="px-3 py-2 font-medium">Delivery</th>
                <th className="px-3 py-2 font-medium">Driver</th>
                <th className="px-3 py-2 font-medium">Truck</th>
                <th className="px-3 py-2 text-right font-medium">Rate</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Invoice</th>
                <th className="px-3 py-2 font-medium">Documents</th>
                <th className="px-3 py-2 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((l) => (
                <Fragment key={l.id}>
                <tr className="border-b border-border last:border-0">
                  <td className="px-3 py-2"><LoadNumberCell load={l} /></td>
                  <td className="px-3 py-2">{l.client}</td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {l.origin} → {l.destination}
                  </td>
                  <td className="num px-3 py-2 text-right">{l.miles}</td>
                  <td className="num px-3 py-2 text-right">
                    {l.miles ? money(l.rate / l.miles) : "—"}
                  </td>
                  <td className="px-3 py-2">{shortDate(l.pickup)}</td>
                  <td className="px-3 py-2">{shortDate(l.delivery)}</td>
                  <td className="px-3 py-2">
                    <select
                      value={l.driver}
                      onChange={(e) => update("loads", l.id, { driver: e.target.value })}
                      className={`${selectClass} min-w-[9rem]`}
                    >
                      <option value="">Unassigned</option>
                      {employees.map((e) => (
                        <option key={e.id} value={e.name}>
                          {e.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <select
                      value={l.truckId ?? ""}
                      onChange={(e) => update("loads", l.id, { truckId: e.target.value })}
                      className={`${selectClass} min-w-[6rem]`}
                    >
                      <option value="">—</option>
                      {trucks.map((t) => (
                        <option key={t.id} value={t.id}>
                          Unit {t.unit}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="num px-3 py-2 text-right">{money(l.rate)}</td>
                  <td className="px-3 py-2">
                    <select
                      value={l.status}
                      onChange={(e) =>
                        update("loads", l.id, { status: e.target.value as LoadStatus })
                      }
                      className={`${selectClass} min-w-[7.5rem]`}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1.5">
                      <select
                        value={l.invoiceStatus ?? "Not invoiced"}
                        onChange={(e) =>
                          update("loads", l.id, {
                            invoiceStatus: e.target.value as Load["invoiceStatus"],
                            invoiceDate:
                              e.target.value === "Sent" ? (l.invoiceDate ?? today()) : l.invoiceDate,
                            paidDate: e.target.value === "Paid" ? today() : "",
                          })
                        }
                        className={`${selectClass} min-w-[7.5rem]`}
                      >
                        {INVOICE_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isOwner ? (
                        <>
                          <DocDownload load={l} kind="invoice" label="Invoice PDF" />
                          <DocDownload load={l} kind="receipt" label="Receipt" />
                        </>
                      ) : null}
                      <DownloadDocLink href={`/print/instructions/${l.id}`}>
                        Loading instructions
                      </DownloadDocLink>
                      <DownloadDocLink href={`/print/timeline/${l.id}`}>Timeline</DownloadDocLink>
                      {isOwner ? (
                        <DownloadDocLink href={`/print/ratecon/${l.id}`}>
                          Rate confirmation
                        </DownloadDocLink>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1.5">
                      <RowButton
                        tone="edit"
                        onClick={() => {
                          setEditing(editing === l.id ? "" : l.id);
                          setOpenRefs("");
                        }}
                      >
                        {editing === l.id ? "Close" : "Edit load"}
                      </RowButton>
                      <RowButton
                        tone="go"
                        onClick={() => {
                          setOpenRefs(openRefs === l.id ? "" : l.id);
                          setEditing("");
                        }}
                      >
                        {openRefs === l.id ? "Close" : "Refs"}
                      </RowButton>
                      {isOwner ? (
                        <RowButton tone="danger" onClick={() => remove("loads", l.id)}>
                          Delete
                        </RowButton>
                      ) : null}
                    </div>
                  </td>
                </tr>
                {editing === l.id ? (
                  <tr className="border-b border-border">
                    <td colSpan={14} className="p-0">
                      <EditPanel
                        title={`Edit load ${l.loadNumber || l.id}`}
                        fields={loadFields(
                          clients.map((c) => c.name),
                          employees.map((e) => e.name),
                          trucks.map((t) => t.id),
                        )}
                        record={l as unknown as Record<string, unknown>}
                        onCancel={() => setEditing("")}
                        onSave={(v) => {
                          update("loads", l.id, {
                            loadNumber: v.loadNumber,
                            brokerLoadNumber: v.brokerLoadNumber,
                            brokerName: v.brokerName,
                            brokerMc: v.brokerMc,
                            client: v.client || l.client,
                            origin: v.origin,
                            destination: v.destination,
                            miles: fieldNum(v.miles),
                            pickup: v.pickup,
                            delivery: v.delivery,
                            driver: v.driver,
                            truckId: v.truckId,
                            rate: fieldNum(v.rate),
                            fuelSurcharge: fieldNum(v.fuelSurcharge),
                            accessorials: fieldNum(v.accessorials),
                            accessorialNote: v.accessorialNote,
                            commodity: v.commodity,
                            weightLbs: fieldNum(v.weightLbs),
                            poNumber: v.poNumber,
                            status: (v.status as LoadStatus) || l.status,
                            invoiceStatus: (v.invoiceStatus as Load["invoiceStatus"]) || undefined,
                            notes: v.notes,
                          });
                          setEditing("");
                        }}
                      />
                    </td>
                  </tr>
                ) : null}
                {openRefs === l.id ? (
                  <tr className="border-b border-border">
                    <td colSpan={14} className="p-0">
                      <LoadRefsPanel load={l} />
                    </td>
                  </tr>
                ) : null}
                </Fragment>
              ))}
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={14} className="px-3 py-6 text-center text-muted-foreground">
                    {loads.length === 0 ? "No loads yet. Use \u201cNew load\u201d to book your first run." : "No loads match these filters."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
