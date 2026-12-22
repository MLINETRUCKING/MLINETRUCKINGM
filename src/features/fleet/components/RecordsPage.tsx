import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Plus, Search, X } from "lucide-react";
import { DateInput } from "@/components/ui/date-input";
import { mdy } from "@/lib/dates";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { PageTitle } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { SplitView } from "@/components/layout/SplitView";
import { canWrite, type Role } from "@/features/auth/roles";
import { RecordDetail } from "@/features/records/components/RecordDetail";

import { COMPUTED, defaults, FIELDS, LOAD_STATUS, type Entity, type Field } from "../fields";
import { checkBrokerFn, nextLoadNumberFn, saveRecordFn, setLoadStatusFn } from "../fleet.functions";
import { recordsQuery } from "../fleet.query";

type Row = Record<string, unknown> & { id: string };

const TITLES: Record<Entity, [string, string]> = {
  driver: ["Drivers", "driver"],
  truck: ["Trucks", "truck"],
  trailer: ["Trailers", "trailer"],
  broker: ["Brokers", "broker"],
  load: ["Loads", "load"],
  expense: ["Expenses", "expense"],
  fuel: ["Fuel", "fuel purchase"],
};

type Options = Record<string, { id: string; label: string; name?: string; truckId?: string | null }[]>;

/** Text a row shows for a field, used by search. */
function cellText(f: Field, row: Row, options: Options) {
  const v = row[f.name];
  if (v == null) return "";
  if (f.kind === "rel") return options[f.rel!]?.find((o) => o.id === v)?.label ?? "";
  if (f.kind === "select") return f.options?.find((o) => o[0] === v)?.[1] ?? String(v);
  if (f.kind === "date") return `${String(v)} ${mdy(v)}`;
  return String(v);
}

/** Only expiry dates get the due-soon / overdue colouring. */
const EXPIRY = new Set(["cdlExpires", "medicalExpires", "annualInspection", "registrationExpires", "insuranceExpires", "rentalEnds"]);

/** Days until a date (negative = past). */
function daysUntil(v: unknown) {
  if (typeof v !== "string") return null;
  return Math.round((Date.parse(v) - Date.now()) / 86_400_000);
}

function Cell({ f, row, options }: { f: Field; row: Row; options: Options }) {
  const v = row[f.name];
  if (v == null || v === "") return <span className="text-faint">—</span>;
  if (f.kind === "rel")
    return <>{options[f.rel!]?.find((o) => o.id === v)?.label ?? "—"}</>;
  if (f.kind === "select")
    return <>{f.options?.find((o) => o[0] === v)?.[1] ?? String(v)}</>;
  if (f.kind === "date" && !EXPIRY.has(f.name)) return <span className="tabular-nums">{mdy(v)}</span>;
  if (f.kind === "date") {
    const d = daysUntil(v);
    const tone =
      d == null
        ? ""
        : d < 0
          ? "bg-destructive/15 text-destructive"
          : d <= 30
            ? "bg-primary text-primary-foreground"
            : "";
    return (
      <span className={`rounded-full px-2 py-0.5 ${tone}`}>{mdy(v)}</span>
    );
  }
  return <>{String(v)}</>;
}

export function RecordsPage({
  entity,
  role,
  tabs,
  detail,
}: {
  entity: Entity;
  role: Role;
  tabs?: React.ReactNode;
  detail?: (id: string) => React.ReactNode;
}) {
  const { data } = useSuspenseQuery(recordsQuery(entity));
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [formDirty, setFormDirty] = useState(false);
  const [backConfirm, setBackConfirm] = useState(false);
  /** Saved loads open locked; the dispatcher presses Edit to change them. */
  const [unlocked, setUnlocked] = useState(false);
  const open = (r: Row | "new" | null) => { setUnlocked(false); setFormDirty(false); setBackConfirm(false); setEditing(r); };
  const hasDetail = entity === "driver" || entity === "truck" || entity === "trailer";
  // With the detail panel open, the left side is just a slim list.
  const slim = hasDetail && editing !== null;
  const allCols = FIELDS[entity].filter((f) => f.column);
  const cols = slim ? allCols.slice(0, 3) : allCols;
  const extra = slim ? [] : (COMPUTED[entity] ?? []);
  const [title, noun] = TITLES[entity];
  const writer = canWrite(role) && role !== "DRIVER";
  const options = data.options as Options;
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const rows = useMemo(() => {
    const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const fields = FIELDS[entity];
    return (data.rows as Row[]).filter((r) => {
      if (status && r.status !== status) return false;
      const d = typeof r.pickupDate === "string" ? r.pickupDate : "";
      if (from && (!d || d < from)) return false;
      if (to && (!d || d > to)) return false;
      if (!terms.length) return true;
      const hay = fields.map((f) => cellText(f, r, options)).join(" ").toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }, [data.rows, q, status, from, to, entity, options]);
  const filtered = q || status || from || to;
  /** New records, and every load, open as a full page instead of the side panel. */
  const full = editing === "new" || (entity === "load" && editing !== null);

  return (
    <>
      <PageTitle
        title={title}
        note={`${filtered ? `${rows.length} of ` : ""}${data.rows.length} ${noun}${data.rows.length === 1 ? "" : "s"}`}
        action={
          writer && !full ? (
            <Button
              onClick={() => open("new")}
              className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80"
            >
              New {noun} <Plus className="size-4" />
            </Button>
          ) : null
        }
      />
      {full ? (
        <div className="mx-auto w-full max-w-4xl shrink-0">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[17px]">{editing === "new" ? `New ${noun}` : `Load ${String(editing.loadNumber ?? "")}`}</h2>
            <span className="flex items-center gap-3">
            {editing !== "new" && writer && !unlocked ? (
              <button type="button" onClick={() => setUnlocked(true)} className="rounded-[10px] bg-primary px-4 py-1.5 text-[13px] text-primary-foreground hover:bg-primary/80">
                Edit
              </button>
            ) : null}
            {backConfirm ? (
              <span className="flex items-center gap-2 text-[12px]">
                Unsaved changes.
                <button type="button" onClick={() => { setBackConfirm(false); setFormDirty(false); setEditing(null); }} className="rounded-[8px] bg-destructive px-2 py-1 text-white">
                  Discard and go back
                </button>
                <button type="button" onClick={() => setBackConfirm(false)} className="text-muted-foreground hover:text-foreground">Keep editing</button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => (formDirty ? setBackConfirm(true) : setEditing(null))}
                className="text-[13px] text-muted-foreground hover:text-foreground"
              >
                ← Back to {noun}s
              </button>
            )}
            </span>
          </div>
          <RecordForm
            key={editing === "new" ? "new" : `${editing.id}-${unlocked}`}
            stacked
            entity={entity}
            row={editing === "new" ? null : editing}
            options={options}
            rows={data.rows as Row[]}
            readOnly={!writer || (editing !== "new" && !unlocked)}
            onDirty={setFormDirty}
            onDone={() => { setFormDirty(false); setBackConfirm(false); setEditing(null); }}
          />
        </div>
      ) : (
      <>
      {tabs}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={entity === "load" ? "Search load #, broker, driver, city…" : `Search ${noun}s…`}
            className="w-full rounded-[10px] border-0 bg-card py-2 pl-9 pr-3 text-[14px] outline-none focus:ring-2 focus:ring-ring"
          />
        </label>
        {entity === "load" ? (
          <>
            <div className="flex flex-wrap gap-1">
              {[["", "All"] as const, ...LOAD_STATUS].map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setStatus(v)}
                  className={`rounded-full px-3 py-1 text-[12px] ${status === v ? "bg-foreground text-background" : "bg-card text-muted-foreground hover:bg-accent"}`}
                >
                  {l}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 text-[12px] text-muted-foreground">
              Pickup
              <DateInput  value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Pickup from" className="rounded-[10px] border-0 bg-card px-2 py-1 text-[13px] outline-none focus:ring-2 focus:ring-ring" />
              to
              <DateInput  value={to} onChange={(e) => setTo(e.target.value)} aria-label="Pickup to" className="rounded-[10px] border-0 bg-card px-2 py-1 text-[13px] outline-none focus:ring-2 focus:ring-ring" />
            </div>
          </>
        ) : null}
        {filtered ? (
          <button
            type="button"
            onClick={() => { setQ(""); setStatus(""); setFrom(""); setTo(""); }}
            className="flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" /> Clear ({rows.length} shown)
          </button>
        ) : null}
      </div>
      <SplitView
        id={entity}
        left={
          <>
          {/* Phone: one card per record. */}
          <ul className="space-y-2 md:hidden">
            {rows.length === 0 ? (
              <li className="rounded-[16px] bg-card px-4 py-10 text-center text-[13px] text-muted-foreground">
                {filtered ? `No ${noun}s match.` : `No ${noun}s yet.`}
              </li>
            ) : (
              rows.slice(0, 300).map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => open(r)}
                    className="w-full rounded-[16px] bg-card p-4 text-left text-[13px] active:bg-accent"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-[15px] font-medium">
                        <Cell f={allCols[0]!} row={r} options={options} />
                      </span>
                      {allCols.find((c) => c.name === "status") ? (
                        <span className="shrink-0 text-[12px] text-muted-foreground">
                          <Cell f={allCols.find((c) => c.name === "status")!} row={r} options={options} />
                        </span>
                      ) : null}
                    </div>
                    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
                      {allCols
                        .slice(1)
                        .filter((c) => c.name !== "status")
                        .slice(0, 6)
                        .map((c) => (
                          <div key={c.name} className="min-w-0">
                            <dt className="text-[11px] text-muted-foreground">{c.label}</dt>
                            <dd className="truncate">
                              <Cell f={c} row={r} options={options} />
                            </dd>
                          </div>
                        ))}
                    </dl>
                  </button>
                </li>
              ))
            )}
            {rows.length > 300 ? (
              <li className="py-2 text-center text-[12px] text-muted-foreground">Showing 300 of {rows.length}. Search to narrow it down.</li>
            ) : null}
          </ul>
          <div className="hidden overflow-x-auto rounded-[16px] bg-card p-2 md:block">
            <table className="w-full text-[13px]">
              <thead className="sticky top-0 z-10 bg-card">
                <tr>
                  {cols.map((c) => (
                    <th
                      key={c.name}
                      className="label px-4 py-3 text-left font-normal"
                    >
                      {c.label}
                    </th>
                  ))}
                  {extra.map(([k, l]) => (
                    <th
                      key={k}
                      className="label px-4 py-3 text-left font-normal"
                    >
                      {l}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={cols.length + extra.length}
                      className="px-4 py-12 text-center text-muted-foreground"
                    >
                      {filtered
                        ? `No ${noun}s match.`
                        : `No ${noun}s yet.${writer ? ` Add the first one with “New ${noun}”.` : ""}`}
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => open(r)}
                      className={`cursor-pointer border-t border-border/70 hover:bg-accent/60 ${editing?.id === r.id ? "bg-secondary" : ""}`}
                    >
                      {cols.map((c, i) => (
                        <td key={c.name} className="whitespace-nowrap px-4 py-3">
                          {entity === "load" && c.name === "status" && writer && !["INVOICED", "PAID"].includes(String(r.status)) ? (
                            <StatusPicker row={r} />
                          ) : (
                            <Cell
                              f={c}
                              row={r}
                              options={options}
                            />
                          )}
                          {i === 0 && detail ? (
                            <span onClick={(e) => e.stopPropagation()}>
                              {detail(r.id)}
                            </span>
                          ) : null}
                        </td>
                      ))}
                      {extra.map(([k]) => (
                        <td
                          key={k}
                          className={`px-4 py-3 tabular-nums ${k === "mpg" && r[k] != null && (Number(r[k]) < 6.5 || Number(r[k]) > 7.5) ? "text-destructive" : "text-muted-foreground"}`}
                        >
                          {r[k] == null ? "—" : String(r[k])}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          </>
        }
        title={
          editing
              ? hasDetail
                ? String(entity === "driver" ? editing.name : `${noun === "truck" ? "Truck" : "Trailer"} ${String(editing.unit)}`)
                : `${writer ? "Edit" : ""} ${noun}`.trim()
              : undefined
        }
        onClose={() => setEditing(null)}
        right={
          editing !== null && hasDetail ? (
            <RecordDetail
              key={editing.id}
              kind={entity as "driver" | "truck" | "trailer"}
              id={editing.id}
              canUpload={writer}
              info={
                <>
                  {detail ? <div className="mb-4 text-[12px] text-muted-foreground">{entity === "driver" ? "Onboarding, offboarding and checklist" : "Inspections and adding new ones"}{detail(editing.id)}</div> : null}
                  <RecordForm
                    entity={entity}
                    row={editing}
                    options={options}
                    rows={data.rows as Row[]}
                    readOnly={!writer}
                    onDone={() => setEditing(null)}
                  />
                </>
              }
            />
          ) : editing !== null ? (
            <RecordForm
              key={editing.id}
              entity={entity}
              row={editing}
              options={options}
              rows={data.rows as Row[]}
              readOnly={!writer}
              onDone={() => setEditing(null)}
            />
          ) : null
        }
      />
      </>
      )}
    </>
  );
}

/** Status straight from the list, without opening the load. */
function StatusPicker({ row }: { row: Row }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  return (
    <select
      aria-label="Status"
      value={String(row.status ?? "")}
      disabled={busy}
      onClick={(e) => e.stopPropagation()}
      onChange={async (e) => {
        const status = e.target.value as "BOOKED" | "IN_TRANSIT" | "DELIVERED" | "INVOICED" | "PAID" | "CANCELLED";
        const rank: Record<string, number> = { BOOKED: 0, IN_TRANSIT: 1, DELIVERED: 2, INVOICED: 3, PAID: 4 };
        const lose = [
          row.status === "PAID" && status !== "PAID" && (row.paidOn || row.amountPaid != null) ? "the paid date and amount" : "",
          (rank[status] ?? 9) <= 2 && row.invoicedOn ? "the invoiced date" : "",
        ].filter(Boolean);
        if (lose.length && !window.confirm(`This clears ${lose.join(" and ")} on load ${String(row.loadNumber)}. Continue?`)) {
          e.target.value = String(row.status ?? "");
          return;
        }
        setBusy(true);
        try {
          await setLoadStatusFn({ data: { id: String(row.id), status } });
          await qc.invalidateQueries({ queryKey: ["records"] });
          await qc.invalidateQueries({ queryKey: ["billing"] });
          await qc.invalidateQueries({ queryKey: ["money"] });
          toast.success(`Load ${String(row.loadNumber)}: ${LOAD_STATUS.find(([v]) => v === status)?.[1] ?? status}`);
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Could not change status");
        } finally {
          setBusy(false);
        }
      }}
      className="cursor-pointer rounded-full border-0 bg-secondary px-2 py-1 text-[12px] outline-none hover:bg-accent focus:ring-2 focus:ring-ring"
    >
      {LOAD_STATUS.filter(([v]) => v !== "INVOICED" && v !== "PAID").map(([v, l]) => (
        <option key={v} value={v}>{l}</option>
      ))}
    </select>
  );
}

const inputCls =
  "w-full rounded-[10px] border-0 bg-card px-3 py-2 text-[14px] outline-none focus:ring-2 focus:ring-ring";

function RecordForm({
  entity,
  row,
  options,
  rows,
  onDone,
  readOnly,
  onDirty,
  stacked,
}: {
  stacked?: boolean;
  onDirty?: (dirty: boolean) => void;
  entity: Entity;
  row: Row | null;
  options: Options;
  rows: Row[];
  onDone: () => void;
  readOnly?: boolean;
}) {
  const qc = useQueryClient();
  const fields = FIELDS[entity];
  const [values, setValues] = useState<Record<string, string>>(() => {
    const v = Object.fromEntries(
      fields.map((f) => [
        f.name,
        row?.[f.name] == null ? "" : String(row[f.name]),
      ]),
    );
    return row ? v : { ...v, ...defaults(entity) };
  });
  const [dirty, setDirty] = useState(false);
  // New load: suggest the next company load number.
  useEffect(() => {
    if (row || entity !== "load" || readOnly) return;
    let live = true;
    nextLoadNumberFn()
      .then(({ next }) => {
        if (live && next) setValues((v) => (v.loadNumber ? v : { ...v, loadNumber: next }));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [row, entity, readOnly]);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    onDirty?.(dirty);
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  // Cities already used on loads, for type-ahead.
  const cities = useMemo(
    () =>
      entity === "load"
        ? [...new Set(rows.flatMap((r) => [r.pickupCity, r.deliveryCity]).filter((c): c is string => typeof c === "string" && c !== ""))].sort()
        : [],
    [entity, rows],
  );
  const set = (name: string, value: string) => {
    setDirty(true);
    setValues((v) => {
      // New driver: switching company <-> owner-operator resets the pay defaults.
      if (!row && entity === "driver" && name === "type")
        return { ...v, ...defaults(entity, { ...v, type: value }) };
      // Load: picking a driver fills their truck and last-used trailer when empty.
      if (entity === "load" && name === "driverId" && !value && !row) return { ...v, driverId: "", truckId: "", trailerId: "" };
      if (entity === "load" && name === "driverId" && value) {
        const truck = options.driver?.find((d) => d.id === value)?.truckId ?? "";
        const last = rows
          .filter((r) => r.driverId === value && r.trailerId)
          .sort((a, b) => String(b.pickupDate ?? "").localeCompare(String(a.pickupDate ?? "")))[0];
        return {
          ...v,
          driverId: value,
          // New load (fields hidden): always the new driver's. Existing load: only fill empty fields.
          truckId: !row ? truck : v.truckId || truck,
          trailerId: !row ? String(last?.trailerId ?? "") : v.trailerId || String(last?.trailerId ?? ""),
        };
      }
      return { ...v, [name]: value };
    });
  };
  const save = useMutation({
    mutationFn: () =>
      saveRecordFn({ data: { entity, id: row?.id, data: values } }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["records"] });
      toast.success("Saved");
      onDone();
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : "Could not save"),
  });
  const groups = [...new Set(fields.map((f) => f.group))];

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          if (!readOnly) e.currentTarget.requestSubmit();
        }
      }}
      className="space-y-6"
    >
      {cities.length ? (
        <datalist id="load-cities">
          {cities.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      ) : null}
      <fieldset disabled={readOnly} className="space-y-6">
        {groups.map((g) => (
          <fieldset key={g} className={stacked ? "rounded-[14px] bg-card p-4" : ""}>
            <legend className={stacked ? "label float-left mb-3 w-full" : "label mb-2"}>{g}</legend>
            <div className={stacked ? "clear-both grid grid-cols-1 gap-3 sm:grid-cols-6" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]"}>
              {fields
                .filter(
                  (f) =>
                    f.group === g &&
                    !f.hidden &&
                    // New load: truck and trailer come from the driver, so they aren't shown.
                    !(entity === "load" && !row && (f.name === "truckId" || f.name === "trailerId")) &&
                    (!f.when || f.when.is.includes(values[f.when.field] || "")),
                )
                .map((f) => (
                  <label
                    key={f.name}
                    className={`block space-y-1 ${stacked ? span(f) : f.kind === "textarea" ? "sm:col-span-2" : ""}`}
                  >
                    <span className="text-[12px] text-muted-foreground">
                      {f.label}
                      {f.required || (!row && f.requiredNew) ? " *" : ""}
                    </span>
                    {f.kind === "rel" ? (
                      <Combobox
                        options={options[f.rel!] ?? []}
                        value={values[f.name]}
                        onChange={(v) => set(f.name, v)}
                        required={f.required || (!row && f.requiredNew)}
                        disabled={readOnly}
                        placeholder={`Type to search ${f.label.toLowerCase()}…`}
                        onCreate={
                          f.rel === "broker" && !readOnly
                            ? async (name) => {
                                try {
                                  const { id } = await saveRecordFn({ data: { entity: "broker", data: { name } } });
                                  await qc.invalidateQueries({ queryKey: ["records"] });
                                  toast.success(`Broker “${name}” added. Add MC # and contacts on the Brokers tab.`);
                                  return id;
                                } catch (e) {
                                  toast.error(e instanceof Error ? e.message : "Could not add broker");
                                }
                              }
                            : undefined
                        }
                        createLabel="Add new broker"
                      />
                    ) : null}
                    {entity === "load" && !row && f.name === "driverId" && values.driverId ? (
                      <span className="block text-[12px] text-muted-foreground">
                        {values.truckId ? `Truck ${options.truck?.find((t) => t.id === values.truckId)?.label ?? ""}` : "No truck on file"} ·{" "}
                        {values.trailerId ? `Trailer ${options.trailer?.find((t) => t.id === values.trailerId)?.label ?? ""}` : "No trailer on file"}
                      </span>
                    ) : null}
                    {f.kind === "rel" ? null : f.kind === "select" ? (
                      <select
                        className={inputCls}
                        required={f.required || (!row && f.requiredNew)}
                        value={values[f.name]}
                        onChange={(e) => set(f.name, e.target.value)}
                      >
                        {!f.required ? (
                          <option value="">—</option>
                        ) : null}
                        {f.options!.map(([v, l]) => (
                          <option key={v} value={v}>
                            {l}
                          </option>
                        ))}
                      </select>
                    ) : f.kind === "textarea" ? (
                      <textarea
                        rows={3}
                        className={inputCls}
                        value={values[f.name]}
                        onChange={(e) => set(f.name, e.target.value)}
                      />
                    ) : f.kind === "date" ? (
                      <DateInput
                        className={inputCls}
                        required={f.required || (!row && f.requiredNew)}
                        value={values[f.name] ?? ""}
                        onChange={(e) => set(f.name, e.target.value)}
                      />
                    ) : (
                      <input
                        className={inputCls}
                        type={
                          f.kind === "number"
                              ? "number"
                              : "text"
                        }
                        step={f.kind === "number" ? "any" : undefined}
                        list={f.name === "pickupCity" || f.name === "deliveryCity" ? "load-cities" : undefined}
                        required={f.required || (!row && f.requiredNew)}
                        value={values[f.name]}
                        onChange={(e) => set(f.name, e.target.value)}
                      />
                    )}
                  </label>
                ))}
            </div>
          </fieldset>
        ))}
      </fieldset>
      {entity === "broker" && !readOnly ? <BrokerCheck mc={values.mc ?? ""} /> : null}
      {readOnly ? null : (
        <div className="sticky bottom-0 z-20 -mx-1 flex items-center justify-end gap-2 rounded-[12px] bg-card/95 px-3 py-2 shadow-[0_-1px_0_var(--border)] backdrop-blur">
          <span className="mr-auto text-[12px] text-muted-foreground">
            {entity === "load" ? <LoadMath values={values} /> : null}
            {dirty ? "Unsaved changes" : "Ctrl+S to save"}
          </span>
          {confirmDiscard ? (
            <Button type="button" variant="ghost" className="text-destructive" onClick={onDone}>
              Discard changes
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              onClick={() => (dirty ? setConfirmDiscard(true) : onDone())}
            >
              Cancel
            </Button>
          )}
          <Button
            type="submit"
            disabled={save.isPending}
            className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80"
          >
            {save.isPending ? "Saving…" : "Save"}
          </Button>
        </div>
      )}
    </form>
  );
}

/** Live total and rate per mile while editing a load. */
function LoadMath({ values }: { values: Record<string, string> }) {
  const total = (Number(values.rate) || 0) + (Number(values.detention) || 0) + (Number(values.extras) || 0);
  const miles = (Number(values.loadedMiles) || 0) + (Number(values.deadheadMiles) || 0);
  if (!total) return null;
  const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
  return (
    <span className="mr-3 font-medium text-foreground">
      {usd(total)}
      {miles ? ` · ${usd(total / miles)}/mi` : ""}
    </span>
  );
}

type Check = Awaited<ReturnType<typeof checkBrokerFn>>;

/** FMCSA authority check for a broker's MC number. */
function BrokerCheck({ mc }: { mc: string }) {
  const [res, setRes] = useState<Check | null>(null);
  const run = useMutation({ mutationFn: () => checkBrokerFn({ data: { mc } }), onSuccess: setRes });
  return (
    <section className="rounded-[12px] bg-secondary p-3 text-[13px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="label">FMCSA check</span>
        <Button type="button" size="sm" variant="ghost" disabled={!mc || run.isPending} onClick={() => run.mutate()} className="rounded-[10px] bg-card">
          {run.isPending ? "Checking…" : mc ? `Check MC ${mc}` : "Add an MC # to check"}
        </Button>
      </div>
      {res ? (
        res.ok ? (
          <div className="mt-2 space-y-1">
            <div>
              {res.legalName ?? "—"}
              {res.dbaName ? ` (${res.dbaName})` : ""} · USDOT {res.dotNumber ?? "—"}
            </div>
            <div className="text-muted-foreground">
              Allowed to operate: {res.allowedToOperate == null ? "unknown" : res.allowedToOperate ? "yes" : "no"} · Broker authority: {res.brokerAuthority ?? "unknown"}
            </div>
            {res.warnings.length ? (
              <ul className="rounded-[8px] bg-destructive/15 p-2 text-destructive">
                {res.warnings.map((w) => (
                  <li key={w}>⚠ {w}</li>
                ))}
              </ul>
            ) : (
              <div className="text-primary">No red flags from FMCSA. This doesn't show whether they pay on time.</div>
            )}
            <a href={res.saferUrl} target="_blank" rel="noreferrer" className="underline">Open in SAFER</a>
          </div>
        ) : (
          <div className="mt-2 text-muted-foreground">
            {res.reason}{" "}
            <a href={res.saferUrl} target="_blank" rel="noreferrer" className="underline">Open in SAFER</a>
          </div>
        )
      ) : null}
    </section>
  );
}

/** Width of a field on the full-page form (6-column grid): short values share a row, long ones get room. */
function span(f: Field) {
  if (f.kind === "textarea") return "sm:col-span-6";
  if (/State$|^state$/.test(f.name) || f.name === "cdlClass") return "sm:col-span-1";
  if (f.kind === "rel" || /City$|name|address|email|vendor|location/i.test(f.name)) return "sm:col-span-3";
  return "sm:col-span-2";
}
