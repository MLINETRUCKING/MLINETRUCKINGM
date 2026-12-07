import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

import { kindLabel, LINE_KINDS } from "../kinds";
import { deductionsFn, deleteDeductionFn, saveDeductionFn } from "../settlements.functions";

const inputCls = "w-full rounded-[10px] border-0 bg-secondary px-3 py-2 text-[13px] outline-none focus:ring-2 focus:ring-ring";
const FREQ = { PERIOD: "Every statement", MONTHLY: "Once a month" } as const;
const usd = (s: string) => `$${Number(s).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Fixed deductions (insurance, ELD…) added automatically to each new statement for this driver. */
export function DriverDeductions({ driverId, canEdit }: { driverId: string; canEdit: boolean }) {
  const qc = useQueryClient();
  const key = ["deductions", driverId];
  const { data } = useQuery({ queryKey: key, queryFn: () => deductionsFn({ data: { driverId } }) });
  const done = () => qc.invalidateQueries({ queryKey: key });
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Could not save");
  const save = useMutation({ mutationFn: saveDeductionFn, onSuccess: done, onError: fail });
  const del = useMutation({ mutationFn: deleteDeductionFn, onSuccess: done, onError: fail });
  if (!data) return <p className="py-8 text-center text-[13px] text-muted-foreground">Loading…</p>;
  const kinds = LINE_KINDS.filter(([k]) => k !== "BONUS" && k !== "REIMBURSEMENT");

  return (
    <div>
      <p className="mb-4 text-[13px] text-muted-foreground">
        These are added to every new settlement for this driver. You can still change them on a draft statement.
      </p>
      {data.length === 0 ? <p className="mb-4 text-[13px] text-faint">No fixed deductions yet.</p> : null}
      <ul className="mb-6 space-y-2">
        {data.map((d) => (
          <li key={d.id} className={`flex items-center gap-3 rounded-[12px] bg-secondary/60 px-3 py-2 text-[13px] ${d.active ? "" : "opacity-50"}`}>
            <div className="min-w-0 flex-1">
              <div>
                {kindLabel(d.kind)}
                {d.description ? <span className="text-muted-foreground"> · {d.description}</span> : null}
              </div>
              <div className="text-[12px] text-muted-foreground">{FREQ[d.frequency as keyof typeof FREQ] ?? d.frequency}</div>
            </div>
            <div className="tabular-nums">{usd(d.amount)}</div>
            {canEdit ? (
              <>
                <button
                  type="button"
                  onClick={() => save.mutate({ data: { ...d, driverId, amount: Number(d.amount), frequency: d.frequency as "PERIOD" | "MONTHLY", active: !d.active } })}
                  className="rounded-[8px] bg-card px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground"
                >
                  {d.active ? "Pause" : "Resume"}
                </button>
                <button type="button" aria-label="Remove" onClick={() => del.mutate({ data: { id: d.id } })} className="text-muted-foreground hover:text-destructive">
                  <Trash2 className="size-4" />
                </button>
              </>
            ) : null}
          </li>
        ))}
      </ul>
      {canEdit ? (
        <form
          className="grid gap-2 rounded-[12px] bg-secondary/60 p-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            save.mutate(
              {
                data: {
                  driverId,
                  kind: String(f.get("kind")),
                  description: String(f.get("description") ?? "") || null,
                  amount: Number(f.get("amount")),
                  frequency: String(f.get("frequency")) as "PERIOD" | "MONTHLY",
                  active: true,
                },
              },
              { onSuccess: () => form.reset() },
            );
          }}
        >
          <select name="kind" className={inputCls} defaultValue="INSURANCE">
            {kinds.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
          <input name="amount" type="number" step="0.01" min="0.01" required placeholder="Amount ($)" className={inputCls} />
          <select name="frequency" className={inputCls} defaultValue="PERIOD">
            <option value="PERIOD">Every statement</option>
            <option value="MONTHLY">Once a month</option>
          </select>
          <input name="description" placeholder="Note (optional)" maxLength={200} className={inputCls} />
          <button type="submit" disabled={save.isPending} className="rounded-[10px] bg-primary px-3 py-2 text-[12px] text-primary-foreground hover:bg-primary/80 sm:col-span-2">
            Add fixed deduction
          </button>
        </form>
      ) : null}
    </div>
  );
}
