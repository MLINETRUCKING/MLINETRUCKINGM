import { Fragment, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader, SiteFooter, PageHeading } from "@/components/tms/Chrome";
import {
  AddSection,
  EditPanel,
  RowButton,
  fieldNum,
  type FieldDef,
} from "@/components/tms/RecordForm";
import { money, type MaintenanceRecord, type Truck } from "@/lib/tms/data";
import { nextId, today, useTms } from "@/lib/tms/store";

const truckFields: FieldDef[] = [
  { name: "unit", label: "Unit #", required: true },
  { name: "year", label: "Year", type: "number", required: true },
  { name: "make", label: "Make", required: true },
  { name: "model", label: "Model" },
  { name: "vin", label: "VIN" },
  { name: "plate", label: "Plate" },
  { name: "odometer", label: "Odometer", type: "number" },
  { name: "lastServiceMiles", label: "Last service (mi)", type: "number" },
  {
    name: "serviceIntervalMiles",
    label: "PM interval (mi)",
    type: "number",
    defaultValue: 25000,
  },
  {
    name: "status",
    label: "Status",
    type: "select",
    options: ["Active", "In shop", "Out of service"],
  },
];

const serviceFields = (truckIds: string[]): FieldDef[] => [
  { name: "truckId", label: "Truck", type: "select", required: true, options: truckIds },
  { name: "date", label: "Date", type: "date", required: true, defaultValue: today() },
  { name: "odometer", label: "Odometer", type: "number", required: true },
  { name: "type", label: "Service type", required: true },
  { name: "vendor", label: "Vendor" },
  { name: "cost", label: "Cost ($)", type: "number", step: "0.01" },
  { name: "note", label: "Note", span: 3 },
];

export const Route = createFileRoute("/_authenticated/trucks")({
  head: () => ({
    meta: [
      { title: "Trucks & maintenance | M-LINE LINK OPERATION Operations Console" },
      {
        name: "description",
        content:
          "Fleet records with VIN, plate, odometer, PM service intervals, service history, and upcoming maintenance due.",
      },
      { property: "og:title", content: "Trucks & maintenance | M-LINE LINK OPERATION" },
      {
        property: "og:description",
        content: "Fleet records, PM intervals, service history, and maintenance due alerts.",
      },
    ],
  }),
  component: Trucks,
});

function Trucks() {
  const { state, add, update, remove } = useTms();
  const [editTruck, setEditTruck] = useState("");
  const [editService, setEditService] = useState("");
  const { trucks, maintenance } = state;

  const dueSoon = trucks.filter(
    (t) => t.odometer - t.lastServiceMiles >= t.serviceIntervalMiles - 2000,
  );
  const maintSpend = maintenance.reduce((s, m) => s + m.cost, 0);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <PageHeading
          title="Trucks & maintenance"
          note={`${trucks.length} units · ${dueSoon.length} due or nearly due for PM service · ${money(maintSpend)} in recorded service`}
        />

        <div className="mt-4">
          <AddSection
            buttonLabel="Add truck"
            submitLabel="Save truck"
            fields={truckFields}
            onSubmit={(v) => {
              const row: Truck = {
                id: `T-${v.unit}`,
                unit: v.unit,
                year: fieldNum(v.year),
                make: v.make,
                model: v.model,
                vin: v.vin,
                plate: v.plate,
                odometer: fieldNum(v.odometer),
                lastServiceMiles: fieldNum(v.lastServiceMiles),
                serviceIntervalMiles: fieldNum(v.serviceIntervalMiles) || 25000,
                status: (v.status as Truck["status"]) || "Active",
              };
              add("trucks", row);
            }}
          />
        </div>

        <div className="panel mt-4 overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-border bg-subtle text-left">
                <th className="px-3 py-2 font-medium">Unit</th>
                <th className="px-3 py-2 font-medium">Equipment</th>
                <th className="px-3 py-2 font-medium">VIN</th>
                <th className="px-3 py-2 font-medium">Plate</th>
                <th className="px-3 py-2 text-right font-medium">Odometer</th>
                <th className="px-3 py-2 text-right font-medium">Next PM at</th>
                <th className="px-3 py-2 text-right font-medium">Miles to PM</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {trucks.map((t) => {
                const nextPm = t.lastServiceMiles + t.serviceIntervalMiles;
                const remaining = nextPm - t.odometer;
                return (
                  <Fragment key={t.id}>
                  <tr className="border-b border-border last:border-0">
                    <td className="num px-3 py-2">{t.unit}</td>
                    <td className="px-3 py-2">
                      {t.year} {t.make} {t.model}
                    </td>
                    <td className="num px-3 py-2 text-muted-foreground">{t.vin || "—"}</td>
                    <td className="num px-3 py-2">{t.plate || "—"}</td>
                    <td className="num px-3 py-2 text-right">{t.odometer.toLocaleString()}</td>
                    <td className="num px-3 py-2 text-right">{nextPm.toLocaleString()}</td>
                    <td
                      className={`num px-3 py-2 text-right ${remaining <= 2000 ? "font-semibold text-destructive" : ""}`}
                    >
                      {remaining.toLocaleString()}
                    </td>
                    <td className="px-3 py-2">
                      <select
                        value={t.status}
                        onChange={(e) =>
                          update("trucks", t.id, { status: e.target.value as Truck["status"] })
                        }
                        className="rounded-sm border border-input bg-card px-2 py-1 text-[12px]"
                      >
                        {["Active", "In shop", "Out of service"].map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1.5">
                        <RowButton
                          tone="edit"
                          onClick={() => setEditTruck(editTruck === t.id ? "" : t.id)}
                        >
                          {editTruck === t.id ? "Close" : "Edit"}
                        </RowButton>
                        <RowButton tone="danger" onClick={() => remove("trucks", t.id)}>
                          Delete
                        </RowButton>
                      </div>
                    </td>
                  </tr>
                  {editTruck === t.id ? (
                    <tr className="border-b border-border">
                      <td colSpan={9} className="p-0">
                        <EditPanel
                          title={`Edit unit ${t.unit}`}
                          fields={truckFields}
                          record={t as unknown as Record<string, unknown>}
                          onCancel={() => setEditTruck("")}
                          onSave={(v) => {
                            update("trucks", t.id, {
                              unit: v.unit || t.unit,
                              year: fieldNum(v.year),
                              make: v.make,
                              model: v.model,
                              vin: v.vin,
                              plate: v.plate,
                              odometer: fieldNum(v.odometer),
                              lastServiceMiles: fieldNum(v.lastServiceMiles),
                              serviceIntervalMiles: fieldNum(v.serviceIntervalMiles) || 25000,
                              status: (v.status as Truck["status"]) || "Active",
                            });
                            setEditTruck("");
                          }}
                        />
                      </td>
                    </tr>
                  ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        <section className="mt-8">
          <h2 className="label">Service history</h2>
          <div className="mt-2">
            <AddSection
              buttonLabel="Log service"
              submitLabel="Save service record"
              fields={[
                ...serviceFields(trucks.map((t) => t.id)),
                {
                  name: "resetPm",
                  label: "Reset PM clock",
                  type: "select",
                  options: ["Yes", "No"],
                },
              ]}
              onSubmit={(v) => {
                const row: MaintenanceRecord = {
                  id: nextId("M-", maintenance, 300),
                  truckId: v.truckId,
                  date: v.date,
                  odometer: fieldNum(v.odometer),
                  type: v.type,
                  vendor: v.vendor,
                  cost: fieldNum(v.cost),
                  note: v.note,
                };
                add("maintenance", row);
                if (v.resetPm !== "No") {
                  update("trucks", v.truckId, {
                    lastServiceMiles: fieldNum(v.odometer),
                    odometer: Math.max(fieldNum(v.odometer), 0),
                  });
                }
              }}
            />
          </div>

          <div className="panel mt-3 overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-border bg-subtle text-left">
                  <th className="px-3 py-2 font-medium">Date</th>
                  <th className="px-3 py-2 font-medium">Truck</th>
                  <th className="px-3 py-2 text-right font-medium">Odometer</th>
                  <th className="px-3 py-2 font-medium">Service</th>
                  <th className="px-3 py-2 font-medium">Vendor</th>
                  <th className="px-3 py-2 text-right font-medium">Cost</th>
                  <th className="px-3 py-2 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {maintenance.map((m) => (
                  <Fragment key={m.id}>
                  <tr className="border-b border-border last:border-0">
                    <td className="num px-3 py-2">{m.date}</td>
                    <td className="num px-3 py-2">{m.truckId}</td>
                    <td className="num px-3 py-2 text-right">{m.odometer.toLocaleString()}</td>
                    <td className="px-3 py-2">
                      {m.type}
                      {m.note ? (
                        <span className="block text-[12px] text-muted-foreground">{m.note}</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{m.vendor || "—"}</td>
                    <td className="num px-3 py-2 text-right">{money(m.cost)}</td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1.5">
                        <RowButton
                          tone="edit"
                          onClick={() => setEditService(editService === m.id ? "" : m.id)}
                        >
                          {editService === m.id ? "Close" : "Edit"}
                        </RowButton>
                        <RowButton tone="danger" onClick={() => remove("maintenance", m.id)}>
                          Delete
                        </RowButton>
                      </div>
                    </td>
                  </tr>
                  {editService === m.id ? (
                    <tr className="border-b border-border">
                      <td colSpan={7} className="p-0">
                        <EditPanel
                          title="Edit service record"
                          fields={serviceFields(trucks.map((t) => t.id))}
                          record={m as unknown as Record<string, unknown>}
                          onCancel={() => setEditService("")}
                          onSave={(v) => {
                            update("maintenance", m.id, {
                              truckId: v.truckId,
                              date: v.date,
                              odometer: fieldNum(v.odometer),
                              type: v.type,
                              vendor: v.vendor,
                              cost: fieldNum(v.cost),
                              note: v.note,
                            });
                            setEditService("");
                          }}
                        />
                      </td>
                    </tr>
                  ) : null}
                  </Fragment>
                ))}
                {maintenance.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">
                      No service records yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
