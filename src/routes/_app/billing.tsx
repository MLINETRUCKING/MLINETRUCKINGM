import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { DateInput } from "@/components/ui/date-input";
import { mdy } from "@/lib/dates";
import { MessageSquare, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { PageTitle } from "@/components/layout/AppShell";
import { canWrite } from "@/features/auth/roles";
import { billingLoadsFn, savePaymentFn } from "@/features/billing/billing.functions";
import { BILLING_STATES, billingState, type BillingState } from "@/features/billing/status";

const billingQuery = () => queryOptions({ queryKey: ["billing"], queryFn: () => billingLoadsFn(), staleTime: 30_000 });

export const Route = createFileRoute("/_app/billing")({
  loader: ({ context }) => context.queryClient.ensureQueryData(billingQuery()),
  component: Billing,
});

const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const LABEL = Object.fromEntries(BILLING_STATES) as Record<BillingState, string>;
const TONE: Record<BillingState, string> = {
  NOT_INVOICED: "bg-secondary text-muted-foreground",
  AWAITING: "bg-highlight/60 text-foreground",
  OVERDUE: "bg-destructive/15 text-destructive",
  FUNDED: "bg-primary/20 text-foreground",
  FUNDED_OVERDUE: "bg-highlight text-foreground ring-1 ring-destructive/40",
  PAID: "bg-primary text-primary-foreground",
  PAID_NO_AMOUNT: "bg-primary/40 text-foreground",
  SHORT: "bg-destructive text-white",
  OVER: "bg-foreground text-background",
};
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const short = (d: string | null) => (d ? mdy(d) : "—");

type Row = Awaited<ReturnType<typeof billingLoadsFn>>[number];

function Billing() {
  const { data } = useSuspenseQuery(billingQuery());
  const { user } = Route.useRouteContext();
  const writer = canWrite(user.role);
  const [state, setState] = useState<BillingState | "">("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(400);
  const t = today();

  const rows = useMemo(() => data.map((r) => ({ ...r, state: billingState(r, t) })), [data, t]);
  const sums = useMemo(() => {
    const m = {} as Record<BillingState, { n: number; amt: number }>;
    for (const [k] of BILLING_STATES) m[k] = { n: 0, amt: 0 };
    for (const r of rows) {
      m[r.state].n++;
      m[r.state].amt += r.state === "SHORT" ? r.total - (r.amountPaid ?? 0) : r.total;
    }
    return m;
  }, [rows]);
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = rows.filter(
    (r) =>
      (!state || r.state === state) &&
      terms.every((w) => [r.loadNumber, r.brokerLoadNumber, r.broker, r.driver].join(" ").toLowerCase().includes(w)),
  );

  return (
    <>
      <PageTitle title="Billing" note="Where each delivered load stands: invoiced, funded, paid, short paid" />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-9">
        {BILLING_STATES.map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => setState(state === k ? "" : k)}
            className={`rounded-[14px] bg-card p-3 text-left shadow-sm ring-2 ${state === k ? "ring-foreground" : "ring-transparent"} hover:bg-accent`}
          >
            <div className="text-[12px] text-muted-foreground">{l}</div>
            <div className="text-[20px] leading-tight">{sums[k].n}</div>
            <div className="text-[12px] text-muted-foreground">
              {k === "SHORT" ? `${usd(sums[k].amt)} missing` : usd(sums[k].amt)}
            </div>
          </button>
        ))}
      </div>
      <label className="relative mb-3 block max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search load #, broker, driver…"
          className="w-full rounded-[10px] border-0 bg-card py-2 pl-9 pr-3 text-[14px] outline-none focus:ring-2 focus:ring-ring"
        />
      </label>
      {shown.length > limit ? (
        <div className="mb-2 text-[12px] text-muted-foreground">
          Showing {limit} of {shown.length}.{" "}
          <button type="button" onClick={() => setLimit(limit + 400)} className="underline hover:text-foreground">Show more</button>
        </div>
      ) : null}
      <div className="overflow-x-auto rounded-[16px] bg-card">
        <table className="w-full min-w-[900px] text-[13px]">
          <thead className="text-left text-[12px] text-muted-foreground">
            <tr>
              {["Load #", "Broker", "Driver", "Delivered", "Total", "Invoiced", "Funded", "Paid", "Amount paid", "Balance", "Status"].map((h) => (
                <th key={h} className="px-3 py-2 font-normal">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr><td colSpan={11} className="px-3 py-10 text-center text-muted-foreground">No loads here.</td></tr>
            ) : (
              shown.slice(0, limit).map((r) => {
                const bal = r.amountPaid !== null ? r.total - r.amountPaid : r.state === "PAID" || r.state === "PAID_NO_AMOUNT" ? 0 : r.total;
                return [
                  <tr
                    key={r.id}
                    onClick={() => setOpen(open === r.id ? null : r.id)}
                    className={`cursor-pointer border-t border-border/50 hover:bg-accent ${open === r.id ? "bg-accent" : ""}`}
                  >
                    <td className="px-3 py-2">{r.notes ? <MessageSquare className="mr-1 inline size-3.5 text-muted-foreground" aria-label="Has comments" /> : null}{r.loadNumber}{r.brokerLoadNumber ? <span className="text-muted-foreground"> · {r.brokerLoadNumber}</span> : null}</td>
                    <td className="px-3 py-2">{r.broker ?? "—"}</td>
                    <td className="px-3 py-2">{r.driver ?? "—"}</td>
                    <td className="px-3 py-2">{short(r.date)}</td>
                    <td className="px-3 py-2 tabular-nums">{usd(r.total)}</td>
                    <td className="px-3 py-2">{short(r.invoicedOn)}</td>
                    <td className="px-3 py-2">{short(r.fundedOn)}</td>
                    <td className="px-3 py-2">{short(r.paidOn)}</td>
                    <td className="px-3 py-2 tabular-nums">{r.amountPaid !== null ? usd(r.amountPaid) : "—"}</td>
                    <td className={`px-3 py-2 tabular-nums ${bal > 0.5 && r.state === "SHORT" ? "text-destructive" : ""}`}>{usd(bal)}</td>
                    <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-[11px] ${TONE[r.state]}`}>{LABEL[r.state]}</span></td>
                  </tr>,
                  open === r.id ? (
                    <tr key={`${r.id}-edit`} className="bg-accent/50">
                      <td colSpan={11} className="px-3 py-3">
                        <div className="sticky left-3 max-w-[calc(100vw-3rem)] md:max-w-none">
                        <PaymentForm row={r} readOnly={!writer} onDone={() => setOpen(null)} />
                        </div>
                      </td>
                    </tr>
                  ) : null,
                ];
              })
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

const inputCls = "w-full rounded-[10px] border-0 bg-card px-3 py-2 text-[14px] outline-none focus:ring-2 focus:ring-ring disabled:opacity-60";

function PaymentForm({ row, readOnly, onDone }: { row: Row; readOnly: boolean; onDone: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    invoicedOn: row.invoicedOn ?? "",
    fundedOn: row.fundedOn ?? "",
    paidOn: row.paidOn ?? "",
    amountPaid: row.amountPaid === null ? "" : String(row.amountPaid),
    notes: row.notes ?? "",
  });
  const [showNotes, setShowNotes] = useState(!!row.notes);
  const save = useMutation({
    mutationFn: () =>
      savePaymentFn({
        data: {
          id: row.id,
          invoicedOn: f.invoicedOn || null,
          fundedOn: f.fundedOn || null,
          paidOn: f.paidOn || null,
          amountPaid: f.amountPaid === "" ? null : Number(f.amountPaid),
          notes: f.notes.trim() || null,
        },
      }),
    onSuccess: async () => {
      toast.success(`Load ${row.loadNumber} saved`);
      await qc.invalidateQueries({ queryKey: ["billing"] });
      await qc.invalidateQueries({ queryKey: ["records"] });
      await qc.invalidateQueries({ queryKey: ["money"] });
      onDone();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
  });
  const paid = f.amountPaid === "" ? null : Number(f.amountPaid);
  const diff = paid === null || Number.isNaN(paid) ? null : paid - row.total;
  const field = (k: keyof typeof f, label: string, type: "date" | "number") => (
    <label className="block space-y-1">
      <span className="text-[12px] text-muted-foreground">{label}</span>
      {type === "date" ? (
        <DateInput value={f[k]} disabled={readOnly} onChange={(e) => setF({ ...f, [k]: e.target.value })} className={inputCls} />
      ) : (
      <input
        type={type}
        step={type === "number" ? "0.01" : undefined}
        min={type === "number" ? 0 : undefined}
        value={f[k]}
        disabled={readOnly}
        onChange={(e) => setF({ ...f, [k]: e.target.value })}
        className={inputCls}
      />
      )}
    </label>
  );
  return (
    <form
      onClick={(e) => e.stopPropagation()}
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      className="grid grid-cols-2 items-end gap-3 sm:grid-cols-6"
    >
      {field("invoicedOn", "Invoiced on", "date")}
      {field("fundedOn", "Funded on", "date")}
      {field("paidOn", "Paid on", "date")}
      {field("amountPaid", `Amount paid (total ${usd(row.total)})`, "number")}
      <div className="text-[12px]">
        {diff === null ? (
          <span className="text-muted-foreground">Leave empty if paid in full</span>
        ) : Math.abs(diff) <= 0.5 ? (
          <span>Paid in full</span>
        ) : diff < 0 ? (
          <span className="text-destructive">Short {usd(-diff)}</span>
        ) : (
          <span>Over {usd(diff)}</span>
        )}
      </div>
      <div className="col-span-2 sm:col-span-6">
        {showNotes ? (
          <label className="block space-y-1">
            <span className="text-[12px] text-muted-foreground">Comments and description</span>
            <textarea
              rows={3}
              value={f.notes}
              disabled={readOnly}
              onChange={(e) => setF({ ...f, notes: e.target.value })}
              placeholder="e.g. Broker short paid lumper, dispute sent 12/20"
              className={inputCls}
            />
          </label>
        ) : readOnly ? null : (
          <button type="button" onClick={() => setShowNotes(true)} className="text-[12px] font-medium text-foreground underline underline-offset-2 hover:text-muted-foreground">
            + Add comment
          </button>
        )}
      </div>
      {readOnly ? null : (
        <div className="flex gap-2">
          <button type="submit" disabled={save.isPending} className="rounded-[10px] bg-primary px-4 py-2 text-[13px] text-primary-foreground hover:bg-primary/80">
            Save
          </button>
          <button type="button" onClick={onDone} className="rounded-[10px] bg-card px-4 py-2 text-[13px]">
            Cancel
          </button>
        </div>
      )}
    </form>
  );
}
