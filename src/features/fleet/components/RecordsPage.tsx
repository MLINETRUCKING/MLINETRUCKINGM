import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { PageTitle } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { canWrite, type Role } from "@/features/auth/roles";

import { COMPUTED, defaults, FIELDS, type Entity, type Field } from "../fields";
import { saveRecordFn } from "../fleet.functions";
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

type Options = Record<string, { id: string; label: string }[]>;

/** Days until a date (negative = past). */
function daysUntil(v: unknown) {
  if (typeof v !== "string") return null;
  return Math.round((Date.parse(v) - Date.now()) / 86_400_000);
}

function Cell({ f, row, options }: { f: Field; row: Row; options: Options }) {
  const v = row[f.name];
  if (v == null || v === "") return <span className="text-faint">—</span>;
  if (f.kind === "rel") return <>{options[f.rel!]?.find((o) => o.id === v)?.label ?? "—"}</>;
  if (f.kind === "select") return <>{f.options?.find((o) => o[0] === v)?.[1] ?? String(v)}</>;
  if (f.kind === "date") {
    const d = daysUntil(v);
    const tone = d == null ? "" : d < 0 ? "bg-destructive/15 text-destructive" : d <= 30 ? "bg-primary text-primary-foreground" : "";
    return <span className={`rounded-full px-2 py-0.5 ${tone}`}>{String(v)}</span>;
  }
  return <>{String(v)}</>;
}

export function RecordsPage({ entity, role, tabs, detail }: { entity: Entity; role: Role; tabs?: React.ReactNode; detail?: (id: string) => React.ReactNode }) {
  const { data } = useSuspenseQuery(recordsQuery(entity));
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const cols = FIELDS[entity].filter((f) => f.column);
  const extra = COMPUTED[entity] ?? [];
  const [title, noun] = TITLES[entity];
  const writer = canWrite(role) && role !== "DRIVER";

  return (
    <>
      <PageTitle
        title={title}
        note={`${data.rows.length} ${noun}${data.rows.length === 1 ? "" : "s"}`}
        action={
          writer ? (
            <Button onClick={() => setEditing("new")} className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
              New {noun} <Plus className="size-4" />
            </Button>
          ) : null
        }
      />
      {tabs}
      <div className="overflow-x-auto rounded-[16px] bg-card p-2">
        <table className="w-full text-[13px]">
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c.name} className="label px-4 py-3 text-left font-normal">
                  {c.label}
                </th>
              ))}
              {extra.map(([k, l]) => (
                <th key={k} className="label px-4 py-3 text-left font-normal">
                  {l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.length === 0 ? (
              <tr>
                <td colSpan={cols.length + extra.length} className="px-4 py-12 text-center text-muted-foreground">
                  No {noun}s yet.{writer ? ` Add the first one with “New ${noun}”.` : ""}
                </td>
              </tr>
            ) : (
              (data.rows as Row[]).map((r) => (
                <tr
                  key={r.id}
                  onClick={writer ? () => setEditing(r) : undefined}
                  className={`border-t border-border/70 ${writer ? "cursor-pointer hover:bg-accent/60" : ""}`}
                >
                  {cols.map((c, i) => (
                    <td key={c.name} className="px-4 py-3">
                      <Cell f={c} row={r} options={data.options as Options} />
                      {i === 0 && detail ? <span onClick={(e) => e.stopPropagation()}>{detail(r.id)}</span> : null}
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
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-[16px] border-0 bg-background sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="display text-[28px]">{editing === "new" ? `New ${noun}` : `Edit ${noun}`}</DialogTitle>
          </DialogHeader>
          {editing !== null ? (
            <RecordForm entity={entity} row={editing === "new" ? null : editing} options={data.options as Options} onDone={() => setEditing(null)} />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

const inputCls = "w-full rounded-[10px] border-0 bg-card px-3 py-2 text-[14px] outline-none focus:ring-2 focus:ring-ring";

function RecordForm({ entity, row, options, onDone }: { entity: Entity; row: Row | null; options: Options; onDone: () => void }) {
  const qc = useQueryClient();
  const fields = FIELDS[entity];
  const [values, setValues] = useState<Record<string, string>>(() => {
    const v = Object.fromEntries(fields.map((f) => [f.name, row?.[f.name] == null ? "" : String(row[f.name])]));
    return row ? v : { ...v, ...defaults(entity) };
  });
  // New driver: switching company <-> owner-operator resets the pay defaults.
  const set = (name: string, value: string) =>
    setValues((v) => (!row && entity === "driver" && name === "type" ? { ...v, ...defaults(entity, { ...v, type: value }) } : { ...v, [name]: value }));
  const save = useMutation({
    mutationFn: () => saveRecordFn({ data: { entity, id: row?.id, data: values } }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["records"] });
      toast.success("Saved");
      onDone();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
  });
  const groups = [...new Set(fields.map((f) => f.group))];

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      className="space-y-6"
    >
      {groups.map((g) => (
        <fieldset key={g}>
          <legend className="label mb-2">{g}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {fields
              .filter((f) => f.group === g && (!f.when || f.when.is.includes(values[f.when.field] || "")))
              .map((f) => (
                <label key={f.name} className={`block space-y-1 ${f.kind === "textarea" ? "sm:col-span-2" : ""}`}>
                  <span className="text-[12px] text-muted-foreground">
                    {f.label}
                    {f.required ? " *" : ""}
                  </span>
                  {f.kind === "select" || f.kind === "rel" ? (
                    <select className={inputCls} value={values[f.name]} onChange={(e) => set(f.name, e.target.value)}>
                      {f.kind === "rel" || !f.required ? <option value="">—</option> : null}
                      {(f.kind === "rel" ? (options[f.rel!] ?? []).map((o) => [o.id, o.label] as const) : f.options!).map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                  ) : f.kind === "textarea" ? (
                    <textarea rows={3} className={inputCls} value={values[f.name]} onChange={(e) => set(f.name, e.target.value)} />
                  ) : (
                    <input
                      className={inputCls}
                      type={f.kind === "date" ? "date" : f.kind === "number" ? "number" : "text"}
                      step={f.kind === "number" ? "any" : undefined}
                      required={f.required}
                      value={values[f.name]}
                      onChange={(e) => set(f.name, e.target.value)}
                    />
                  )}
                </label>
              ))}
          </div>
        </fieldset>
      ))}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending} className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
          {save.isPending ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}
