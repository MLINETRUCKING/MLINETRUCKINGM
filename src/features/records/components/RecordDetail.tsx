import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, FileText, Upload } from "lucide-react";
import { mdy } from "@/lib/dates";
import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { DriverDeductions } from "@/features/settlements/components/DriverDeductions";

import { categoryLabel, DOC_CATEGORIES, type RecordKind } from "../categories";
import { recordFilesFn, recordHistoryFn, uploadRecordFileFn } from "../records.functions";

const TABS = [
  ["info", "Info"],
  ["history", "History"],
  ["docs", "Documents"],
  ["deductions", "Deductions"],
] as const;
type Tab = (typeof TABS)[number][0];

/** Right-panel detail for a driver, truck or trailer: Info (the form), History and versioned Documents. */
export function RecordDetail({ kind, id, info, canUpload }: { kind: RecordKind; id: string; info: ReactNode; canUpload: boolean }) {
  const [tab, setTab] = useState<Tab>("info");
  return (
    <div>
      <div className="mb-5 flex gap-1.5">
        {TABS.filter(([k]) => k !== "deductions" || kind === "driver").map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-full px-4 py-1.5 text-[12px] ${tab === k ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"}`}
          >
            {l}
          </button>
        ))}
      </div>
      {tab === "info" ? (
        info
      ) : tab === "history" ? (
        <History kind={kind} id={id} />
      ) : tab === "deductions" ? (
        <DriverDeductions driverId={id} canEdit={canUpload} />
      ) : (
        <Documents kind={kind} id={id} canUpload={canUpload} />
      )}
    </div>
  );
}

const Loading = () => <p className="py-8 text-center text-[13px] text-muted-foreground">Loading…</p>;
const Empty = ({ children }: { children: ReactNode }) => <p className="text-[13px] text-faint">{children}</p>;

function Section({ title, children, note }: { title: string; children: ReactNode; note?: ReactNode }) {
  return (
    <section className="mb-6">
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="label">{title}</h3>
        {note ? <span className="text-[12px] text-muted-foreground">{note}</span> : null}
      </div>
      {children}
    </section>
  );
}

function Rows({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr>{head.map((h) => <th key={h} className="px-2 py-1.5 text-left text-[11px] font-normal text-muted-foreground">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-border/70">
              {r.map((c, j) => <td key={j} className="whitespace-nowrap px-2 py-2 tabular-nums">{c ?? "—"}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const $ = (s: string) => `$${Number(s).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

function History({ kind, id }: { kind: RecordKind; id: string }) {
  const { data: h } = useQuery({ queryKey: ["record-history", kind, id], queryFn: () => recordHistoryFn({ data: { kind, id } }) });
  if (!h) return <Loading />;
  const span = (g: typeof h.used) => (
    <Section title={g.label}>
      {g.rows.length ? (
        <Rows head={["", "From", "To", "Loads", "Gross"]} rows={g.rows.map((r) => [r.name, r.from, r.to, r.loads, $(r.gross)])} />
      ) : (
        <Empty>No loads recorded yet.</Empty>
      )}
    </Section>
  );
  return (
    <div>
      {h.current ? (
        <p className="mb-5 text-[13px] text-muted-foreground">
          Now: <span className="text-foreground">{h.current}</span>
        </p>
      ) : null}
      {h.events.length ? (
        <Section title="Timeline">
          <Rows head={["Date", "Event"]} rows={h.events.map((e) => [e.date, e.text])} />
        </Section>
      ) : null}
      {span(h.used)}
      {span(h.used2)}
      {kind !== "driver" ? (
        <Section title="Inspections">
          {h.inspections.length ? <Rows head={["Date", "Type", "Result"]} rows={h.inspections.map((i) => [i.date, i.type, i.result])} /> : <Empty>No inspections yet.</Empty>}
        </Section>
      ) : null}
      {h.maintenance ? (
        <Section title="Maintenance & repairs" note={`Total ${$(h.maintenance.total)}`}>
          {h.maintenance.rows.length ? <Rows head={["Date", "Type", "Vendor", "Amount"]} rows={h.maintenance.rows.map((e) => [e.date, e.category, e.vendor, $(e.amount)])} /> : <Empty>No repairs recorded.</Empty>}
        </Section>
      ) : null}
      {kind === "driver" ? (
        <Section title="Settlements">
          {h.settlements.length ? <Rows head={["#", "Period", "Gross", "Net", "Status"]} rows={h.settlements.map((s) => [s.number, s.period, $(s.gross), $(s.net), s.status])} /> : <Empty>No settlements yet.</Empty>}
        </Section>
      ) : null}
      <Section title="Recent loads">
        {h.loads.length ? <Rows head={["Pickup", "Load", "Lane", "Rate", "Status"]} rows={h.loads.map((l) => [l.pickupDate, l.loadNumber, l.lane, $(l.rate), l.status])} /> : <Empty>No loads yet.</Empty>}
      </Section>
    </div>
  );
}

const inputCls = "w-full rounded-[10px] border-0 bg-secondary px-3 py-2 text-[13px] outline-none focus:ring-2 focus:ring-ring";

function Documents({ kind, id, canUpload }: { kind: RecordKind; id: string; canUpload: boolean }) {
  const qc = useQueryClient();
  const key = ["record-files", kind, id];
  const { data } = useQuery({ queryKey: key, queryFn: () => recordFilesFn({ data: { kind, id } }) });
  const [open, setOpen] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  if (!data) return <Loading />;
  return (
    <div>
      {canUpload ? <UploadForm kind={kind} id={id} onDone={refresh} /> : null}
      <Section title="Documents">
        {data.filed.length === 0 ? <Empty>Nothing filed yet.</Empty> : null}
        <ul className="space-y-2">
          {data.filed.map((g) => {
            const cur = g.versions[0];
            return (
              <li key={g.groupId} className="rounded-[12px] bg-secondary/60 p-3">
                <div className="flex items-start gap-3">
                  <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <a href={`/api/documents/${cur.id}`} target="_blank" rel="noreferrer" className="block truncate text-[14px] hover:underline">{g.title}</a>
                    <div className="text-[12px] text-muted-foreground">
                      {categoryLabel(kind, g.category)} · v{cur.version} · {mdy(cur.date)}
                      {cur.note ? ` · ${cur.note}` : ""}
                    </div>
                  </div>
                  {canUpload ? <NewVersion kind={kind} id={id} groupId={g.groupId} onDone={refresh} /> : null}
                  {g.versions.length > 1 ? (
                    <button type="button" onClick={() => setOpen(open === g.groupId ? null : g.groupId)} className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground">
                      {g.versions.length} versions <ChevronDown className={`size-3.5 transition-transform ${open === g.groupId ? "rotate-180" : ""}`} />
                    </button>
                  ) : null}
                </div>
                {open === g.groupId ? (
                  <ul className="mt-2 space-y-1 border-t border-border/70 pl-7 pt-2">
                    {g.versions.map((v) => (
                      <li key={v.id} className="text-[12px]">
                        <a href={`/api/documents/${v.id}`} target="_blank" rel="noreferrer" className="hover:underline">v{v.version}</a>
                        <span className="text-muted-foreground"> · {mdy(v.date)} · {v.name}{v.note ? ` · ${v.note}` : ""}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      </Section>
      {data.linked.length ? (
        <Section title="From onboarding, compliance and inspections">
          <Rows head={["Date", "File", "Where"]} rows={data.linked.map((d) => [d.date, <a key={d.id} href={`/api/documents/${d.id}`} target="_blank" rel="noreferrer" className="hover:underline">{d.name}</a>, d.from])} />
        </Section>
      ) : null}
    </div>
  );
}

async function send(fd: FormData) {
  try {
    await uploadRecordFileFn({ data: fd });
    toast.success("Uploaded");
    return true;
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "Upload failed");
    return false;
  }
}

function UploadForm({ kind, id, onDone }: { kind: RecordKind; id: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="mb-6 grid gap-2 rounded-[12px] bg-secondary/60 p-3 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        fd.set("kind", kind);
        fd.set("id", id);
        setBusy(true);
        if (await send(fd)) {
          form.reset();
          onDone();
        }
        setBusy(false);
      }}
    >
      <select name="category" className={inputCls} defaultValue={DOC_CATEGORIES[kind][0][0]}>
        {DOC_CATEGORIES[kind].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <input name="title" placeholder="Title (optional)" className={inputCls} maxLength={200} />
      <input name="file" type="file" required accept="application/pdf,image/*" className="text-[12px] sm:col-span-2" />
      <button type="submit" disabled={busy} className="inline-flex items-center justify-center gap-1.5 rounded-[10px] bg-primary px-3 py-2 text-[12px] text-primary-foreground hover:bg-primary/80 sm:col-span-2">
        <Upload className="size-3.5" /> {busy ? "Uploading…" : "Add document"}
      </button>
    </form>
  );
}

/** Upload an amended file as the next version; earlier versions stay available. */
function NewVersion({ kind, id, groupId, onDone }: { kind: RecordKind; id: string; groupId: string; onDone: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" onClick={() => ref.current?.click()} className="shrink-0 rounded-[8px] bg-card px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground">
        New version
      </button>
      <input
        ref={ref}
        type="file"
        accept="application/pdf,image/*"
        className="sr-only"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const fd = new FormData();
          fd.set("kind", kind);
          fd.set("id", id);
          fd.set("groupId", groupId);
          fd.set("category", "OTHER");
          fd.set("file", file);
          if (await send(fd)) onDone();
          e.target.value = "";
        }}
      />
    </>
  );
}
