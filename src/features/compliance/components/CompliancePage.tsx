import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { FileText, Plus, Upload } from "lucide-react";
import { DateInput } from "@/components/ui/date-input";
import { mdy } from "@/lib/dates";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { PageTitle } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { SplitView } from "@/components/layout/SplitView";
import { canWrite, type Role } from "@/features/auth/roles";

import {
  deleteItemFn,
  renewFieldFn,
  saveItemFn,
  uploadFn,
} from "../compliance.functions";
import { complianceQuery } from "../compliance.query";
import { KINDS, kindLabel, urgency, type Subject } from "../kinds";

type Data = Awaited<
  ReturnType<ReturnType<typeof complianceQuery>["queryFn"] & {}>
>;
type Entry = Data["entries"][number];

const FILTERS = [
  ["all", "All"],
  ["overdue", "Overdue"],
  ["week", "Within 7 days"],
  ["month", "Within 30 days"],
] as const;

export const TONE = {
  overdue: "bg-destructive/15 text-destructive",
  week: "bg-primary text-primary-foreground",
  month: "bg-secondary text-foreground",
  ok: "text-muted-foreground",
} as const;

export function dueText(days: number) {
  if (days < 0) return `${-days} day${days === -1 ? "" : "s"} overdue`;
  if (days === 0) return "Due today";
  return `In ${days} day${days === 1 ? "" : "s"}`;
}

const inputCls =
  "w-full rounded-[10px] border-0 bg-card px-3 py-2 text-[14px] outline-none focus:ring-2 focus:ring-ring";

export function CompliancePage({ role }: { role: Role }) {
  const { data } = useSuspenseQuery(complianceQuery());
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [editing, setEditing] = useState<Entry | "new" | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const writer = canWrite(role) && role !== "DRIVER";
  const counts = {
    overdue: data.entries.filter((e) => e.days < 0).length,
    week: data.entries.filter((e) => urgency(e.days) === "week").length,
    month: data.entries.filter((e) => urgency(e.days) === "month").length,
  };
  const [cat, setCat] = useState("");
  const [newCategory, setNewCategory] = useState(false);
  const [prevCat, setPrevCat] = useState<string | null>(null);
  const openNew = (adding: boolean) => {
    setNewCategory(adding);
    setPrevCat(cat);
    setEditing("new");
  };
  const close = () => {
    if (prevCat !== null) setCat(prevCat);
    setPrevCat(null);
    setEditing(null);
  };
  const categories = [...data.entries.reduce((m, e) => m.set(e.label, (m.get(e.label) ?? 0) + 1), new Map<string, number>())].sort((a, b) => a[0].localeCompare(b[0]));
  const rows = data.entries.filter((e) => (filter === "all" || urgency(e.days) === filter) && (!cat || e.label === cat));

  return (
    <>
      <PageTitle
        title="Compliance"
        note="Every expiring document and filing, soonest first."
        action={
          writer ? (
            <Button
              onClick={() => openNew(false)}
              className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80"
            >
              Track item <Plus className="size-4" />
            </Button>
          ) : null
        }
      />

      <div className="mb-3 grid gap-3 lg:grid-cols-[1.1fr_2fr]">
        <section
          className={`rounded-[16px] p-6 ${data.notCleared.length ? "glow bg-card" : "bg-card"}`}
        >
          <p className="text-[15px]">Not cleared to drive</p>
          {data.notCleared.length === 0 ? (
            <p className="mt-6 text-[13px] text-muted-foreground">
              Every active driver is clear.
            </p>
          ) : (
            <ul className="mt-4 space-y-2">
              {data.notCleared.map((d) => (
                <li
                  key={d.id}
                  className="rounded-[10px] bg-accent px-3 py-2 text-[13px]"
                >
                  <span className="font-medium">{d.name}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    ·{" "}
                    {d.reasons
                      .map((r) =>
                        r.startsWith("Onboarding") ? r : `${r} expired`,
                      )
                      .join(", ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <div className="grid gap-3 sm:grid-cols-3">
          {(["overdue", "week", "month"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(filter === k ? "all" : k)}
              className={`flex min-h-[130px] flex-col justify-between rounded-[16px] p-5 text-left ${filter === k ? "bg-secondary" : "bg-card"}`}
            >
              <span className="text-[15px]">
                {FILTERS.find((f) => f[0] === k)![1]}
              </span>
              <span className="display text-[44px] leading-none">
                {counts[k]}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {[["", `All (${data.entries.length})`] as const, ...(cat && !categories.some(([c]) => c === cat) ? [[cat, 0] as [string, number]] : []), ...categories].map((x) => (typeof x[1] === "number" ? ([x[0], `${x[0]} (${x[1]})`] as const) : (x as readonly [string, string]))).map(([k, l]) => (
          <button
            key={k || "all"}
            type="button"
            onClick={() => setCat(k)}
            className={`rounded-[10px] px-4 py-2 text-[12px] ${cat === k ? "bg-secondary text-foreground" : "bg-card text-muted-foreground"}`}
          >
            {l}
          </button>
        ))}
        {writer ? (
          <button
            type="button"
            onClick={() => openNew(true)}
            className="rounded-[10px] bg-card px-4 py-2 text-[12px] font-medium text-foreground underline underline-offset-2 hover:bg-accent"
          >
            + New category
          </button>
        ) : null}
        {filter !== "all" ? (
          <button type="button" onClick={() => setFilter("all")} className="ml-2 text-[12px] text-muted-foreground hover:text-foreground">
            Showing {FILTERS.find((f) => f[0] === filter)![1].toLowerCase()} · show all dates
          </button>
        ) : null}
      </div>

      <SplitView
        id="compliance"
        left={
          <div className="overflow-x-auto rounded-[16px] bg-card p-2">
            <table className="w-full text-[13px]">
              <thead className="sticky top-0 z-10 bg-card">
                <tr>
                  {["Who", "What", "Due", "", "Documents", ""].map((h, i) => (
                    <th
                      key={i}
                      className="label px-4 py-3 text-left font-normal"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-12 text-center text-muted-foreground"
                    >
                      Nothing here. Dates from driver, truck and trailer
                      profiles show up automatically.
                    </td>
                  </tr>
                ) : (
                  rows.map((e) => (
                    <tr
                      key={e.key}
                      onClick={writer ? () => { setUnlocked(false); setEditing(e); } : undefined}
                      className={`border-t border-border/70 ${writer ? "cursor-pointer hover:bg-accent/60" : ""} ${editing !== "new" && editing?.key === e.key ? "bg-secondary" : ""}`}
                    >
                      <td className="whitespace-nowrap px-4 py-3">{e.subjectName}</td>
                      <td className="whitespace-nowrap px-4 py-3">{e.label}</td>
                      <td className="px-4 py-3 tabular-nums">{mdy(e.dueDate)}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 ${TONE[urgency(e.days)]}`}
                        >
                          {dueText(e.days)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {e.docs.map((d) => (
                          <a
                            key={d.id}
                            href={`/api/documents/${d.id}`}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(ev) => ev.stopPropagation()}
                            className="mr-2 inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                          >
                            <FileText className="size-3.5" /> {d.name}
                          </a>
                        ))}
                      </td>
                      <td className="sticky right-0 whitespace-nowrap bg-card px-4 py-3 text-right">
                        {writer ? (
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setUnlocked(true);
                              setEditing(e);
                            }}
                            className="rounded-[8px] bg-secondary px-3 py-1 text-[12px] hover:bg-accent"
                          >
                            Edit
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        }
        title={
          editing === "new"
            ? "Track an item"
            : editing
              ? `${editing.label} · ${editing.subjectName}`
              : undefined
        }
        onClose={close}
        right={
          editing !== null ? (
            <ItemForm
              key={editing === "new" ? `new-${newCategory}` : `${editing.key}-${unlocked}`}
              startLocked={!unlocked}
              startAdding={editing === "new" && newCategory}
              onKind={editing === "new" ? (label) => setCat(label) : undefined}
              entry={editing === "new" ? null : editing}
              options={data.options}
              custom={data.entries.filter((e) => e.itemId !== null).map((e) => [e.subject, e.kind] as const)}
              onDone={close}
            />
          ) : null
        }
      />
    </>
  );
}

function ItemForm({
  entry,
  options,
  custom,
  startLocked = true,
  startAdding = false,
  onKind,
  onDone,
}: {
  /** Tells the page which category is picked, so the list shows only those. */
  onKind?: (label: string) => void;
  startAdding?: boolean;
  startLocked?: boolean;
  entry: Entry | null;
  options: Data["options"];
  custom: (readonly [string, string])[];
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const isField = entry !== null && entry.itemId === null;
  const [subject, setSubject] = useState<Subject>(entry?.subject ?? "DRIVER");
  const [subjectId, setSubjectId] = useState(entry?.subjectId ?? "");
  const [kind, setKind] = useState(entry?.kind ?? (startAdding ? "" : KINDS.DRIVER[0]![0]));
  const [dueDate, setDueDate] = useState(entry?.dueDate ?? "");
  const [notes, setNotes] = useState(entry?.notes ?? "");
  const [file, setFile] = useState<File | null>(null);
  /** Saved items open locked; Edit unlocks them. */
  const [locked, setLocked] = useState(entry !== null && startLocked);
  const [adding, setAdding] = useState(startAdding);
  const builtIn = KINDS[subject];

  const extra = [...new Set(custom.filter(([s, k]) => s === subject && !builtIn.some(([v]) => v === k)).map(([, k]) => k))];
  if (kind && !builtIn.some(([v]) => v === kind) && !extra.includes(kind) && !adding) extra.push(kind);

  const done = async (msg: string) => {
    await qc.invalidateQueries({ queryKey: ["compliance"] });
    await qc.invalidateQueries({ queryKey: ["records"] });
    toast.success(msg);
    onDone();
  };
  const fail = (e: unknown) =>
    toast.error(e instanceof Error ? e.message : "Something went wrong");

  const save = useMutation({
    mutationFn: async () => {
      if (isField) {
        await renewFieldFn({
          data: {
            subject: entry!.subject as "DRIVER" | "TRUCK" | "TRAILER",
            id: entry!.subjectId!,
            kind: entry!.kind,
            dueDate,
          },
        });
        return;
      }
      const { id } = await saveItemFn({
        data: {
          id: entry?.itemId ?? undefined,
          subject,
          subjectId: subject === "COMPANY" ? null : subjectId || null,
          kind: kind.trim(),
          dueDate,
          notes: notes || null,
        },
      });
      if (file) {
        const fd = new FormData();
        fd.set("itemId", id);
        fd.set("file", file);
        await uploadFn({ data: fd });
      }
    },
    onSuccess: () => done("Saved"),
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: () => deleteItemFn({ data: { id: entry!.itemId! } }),
    onSuccess: () => done("Removed"),
    onError: fail,
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <fieldset disabled={locked} className="space-y-4">
      {isField ? (
        <p className="text-[13px] text-muted-foreground">
          Set the new expiry date. It also updates the profile.
        </p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-[12px] text-muted-foreground">For</span>
              <select
                className={inputCls}
                value={subject}
                onChange={(e) => {
                  const s = e.target.value as Subject;
                  setSubject(s);
                  setSubjectId("");
                  setKind(KINDS[s][0]![0]);
                }}
              >
                <option value="DRIVER">Driver</option>
                <option value="TRUCK">Truck</option>
                <option value="TRAILER">Trailer</option>
                <option value="COMPANY">Company</option>
              </select>
            </label>
            {subject !== "COMPANY" ? (
              <label className="block space-y-1">
                <span className="text-[12px] text-muted-foreground">
                  Which one *
                </span>
                <select
                  className={inputCls}
                  required
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                >
                  <option value="">—</option>
                  {options[subject].map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
          <label className="block space-y-1">
            <span className="flex items-center justify-between text-[12px] text-muted-foreground">
              What
              <button
                type="button"
                onClick={() => {
                  setAdding(!adding);
                  setKind(adding ? builtIn[0]![0] : "");
                }}
                className="text-[12px] text-primary hover:underline"
              >
                {adding ? "Pick from the list" : "+ New category"}
              </button>
            </span>
            {adding ? (
              <input
                className={inputCls}
                required
                maxLength={40}
                autoFocus
                placeholder="e.g. Hazmat endorsement"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
              />
            ) : (
              <select
                className={inputCls}
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value);
                  onKind?.(kindLabel(subject, e.target.value));
                }}
              >
                {builtIn.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
                {extra.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            )}
          </label>
        </>
      )}
      <label className="block space-y-1">
        <span className="text-[12px] text-muted-foreground">
          Due / expires *
        </span>
        <DateInput
          
          required
          className={inputCls}
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
        />
      </label>
      {!isField ? (
        <>
          <label className="block space-y-1">
            <span className="text-[12px] text-muted-foreground">Notes</span>
            <textarea
              rows={2}
              className={inputCls}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
          <label className="flex cursor-pointer items-center gap-2 rounded-[10px] bg-card px-3 py-2 text-[13px] text-muted-foreground">
            <Upload className="size-4" />
            <span className="truncate">
              {file
                ? file.name
                : "Attach a document (PDF or photo, up to 4 MB)"}
            </span>
            <input
              type="file"
              accept="application/pdf,image/*"
              className="sr-only"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>
        </>
      ) : null}
      </fieldset>
      <div className="flex items-center justify-between gap-2">
        {entry?.itemId && !locked ? (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive"
            onClick={() => remove.mutate()}
            disabled={remove.isPending}
          >
            Remove
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
          {locked ? (
            <Button
              type="button"
              onClick={() => setLocked(false)}
              className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80"
            >
              Edit
            </Button>
          ) : (
          <Button
            type="submit"
            disabled={save.isPending}
            className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80"
          >
            {save.isPending ? "Saving…" : "Save"}
          </Button>
          )}
        </div>
      </div>
    </form>
  );
}
