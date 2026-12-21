import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { DateInput } from "@/components/ui/date-input";
import { mdy } from "@/lib/dates";
import { ArrowLeft, Printer, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ADDS, kindLabel, LINE_KINDS } from "@/features/settlements/kinds";
import { addLineFn, deleteSettlementFn, fetchLoadsFn, removeLineFn, setLoadFn, setStatusFn } from "@/features/settlements/settlements.functions";
import { settlementQuery } from "@/features/settlements/settlements.query";

import { money, STATUS_TONE } from "@/features/settlements/format";
import type { Role } from "@/features/auth/roles";

export const Route = createFileRoute("/_app/settlements/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(settlementQuery(params.id)),
  component: StatementPage,
});

function StatementPage() {
  const { id } = Route.useParams();
  const { user } = Route.useRouteContext();
  return <StatementView id={id} role={user.role} />;
}

const inputCls = "w-full rounded-[10px] border-0 bg-card px-3 py-2 text-[13px] outline-none focus:ring-2 focus:ring-ring";

/** One statement; full page, or embedded in the settlements split view. */
export function StatementView({ id, role, embedded, onDeleted }: { id: string; role: Role; embedded?: boolean; onDeleted?: () => void }) {
  const user = { role };
  const { data: s } = useSuspenseQuery(settlementQuery(id));
  const qc = useQueryClient();
  const navigate = useNavigate();
  const office = user.role === "OWNER" || user.role === "OFFICE";
  const draft = s.status === "DRAFT" && office;

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["settlements"] });
    await qc.invalidateQueries({ queryKey: ["records", "load"] });
  };
  const run = <T,>(fn: (v: T) => Promise<unknown>) =>
    useMutation({ mutationFn: fn, onSuccess: refresh, onError: (e) => toast.error(e instanceof Error ? e.message : "Something went wrong") });
  const status = run((to: "DRAFT" | "APPROVED" | "PAID") => setStatusFn({ data: { id, to } }));
  const load = run((v: { loadId: string; attach: boolean }) => setLoadFn({ data: { settlementId: id, ...v } }));
  const fetchLoads = useMutation({
    mutationFn: () => fetchLoadsFn({ data: { settlementId: id } }),
    onSuccess: async (r) => {
      toast[r.count ? "success" : "info"](r.count ? `${r.count} load${r.count === 1 ? "" : "s"} added` : "No new loads qualify. See the list below for why.");
      await refresh();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not fetch loads"),
  });
  const removeLine = run((lineId: string) => removeLineFn({ data: { id: lineId } }));
  const del = useMutation({
    mutationFn: () => deleteSettlementFn({ data: { id } }),
    onSuccess: async () => {
      await refresh();
      if (onDeleted) onDeleted();
      else await navigate({ to: "/settlements" });
    },
  });

  return (
    <div className={embedded ? "" : "mx-auto max-w-5xl"}>
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-2">
        {embedded ? (
          <Link to="/settlements/$id" params={{ id }} className="text-[13px] text-muted-foreground hover:text-foreground">
            Open full page
          </Link>
        ) : (
          <Link to="/settlements" className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" /> Settlements
          </Link>
        )}
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="ghost" className="rounded-[10px] bg-card">
            <a href={`/print/statement/${id}`} target="_blank" rel="noreferrer">
              <Printer className="size-4" /> Print / PDF
            </a>
          </Button>
          {office && s.status === "DRAFT" ? (
            <>
              <Button variant="ghost" className="rounded-[10px] text-destructive" onClick={() => del.mutate()}>
                Delete draft
              </Button>
              <Button onClick={() => status.mutate("APPROVED")} className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
                Approve & lock
              </Button>
            </>
          ) : null}
          {office && s.status === "APPROVED" ? (
            <>
              <Button variant="ghost" className="rounded-[10px] bg-card" onClick={() => status.mutate("DRAFT")}>
                Unlock
              </Button>
              <Button onClick={() => status.mutate("PAID")} className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
                Mark paid
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <div className="glow rounded-[16px] bg-card p-6 print:bg-white">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="label">M-Line Link Operation · Settlement S-{s.number}</p>
            <h1 className="display mt-2 text-[40px] leading-none">{s.driver}</h1>
            <p className="mt-2 text-[13px] text-muted-foreground">
              {mdy(s.periodStart)} – {mdy(s.periodEnd)}
              {s.payDate ? ` · paid ${mdy(s.payDate)}` : ""}
            </p>
            <p className="mt-1 text-[12px] text-muted-foreground">{s.terms}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-[12px] ${STATUS_TONE[s.status]}`}>{s.status.toLowerCase()}</span>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-4">
          {[
            ["Gross", s.gross],
            ["Driver pay", s.driverPay],
            ["Deductions", s.deductions],
            ["Net pay", s.net],
          ].map(([l, v], i) => (
            <div key={l} className={`rounded-[12px] p-4 ${i === 3 ? "bg-primary text-primary-foreground" : "bg-accent"}`}>
              <p className="text-[12px] opacity-70">{l}</p>
              <p className="display mt-1 text-[28px] leading-none">{money(v!)}</p>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[12px] text-muted-foreground">
          <span>
            This period gross {money(s.gross)}
            {s.previous ? (
              <>
                {" "}· last period (S-{s.previous.number}, {s.previous.period}) {money(s.previous.gross)}{" "}
                <span className={Number(s.gross) >= Number(s.previous.gross) ? "text-foreground" : "text-destructive"}>
                  ({Number(s.gross) >= Number(s.previous.gross) ? "+" : "−"}
                  {money(Math.abs(Number(s.gross) - Number(s.previous.gross)))})
                </span>
              </>
            ) : (
              " · no earlier statement"
            )}
          </span>
          {s.driverType === "OWNER_OPERATOR" ? <span>Escrow held to date: {money(s.escrowHeld)}</span> : null}
        </div>
      </div>

      {s.companyPnl ? (
        <section className="no-print mt-3 rounded-[16px] bg-card p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[15px]">Company profit for this period</p>
            <p className="text-[11px] text-muted-foreground">
              Office only, not on the driver's statement.{" "}
              {s.driverType === "COMPANY" ? "Fuel and expenses are this driver's and truck's in the period." : "Owner-operators pay their own fuel and costs."}
            </p>
          </div>
          <div className="mt-3 grid gap-2 text-[13px] sm:grid-cols-5">
            {[
              ["Gross", s.companyPnl.gross, ""],
              [s.driverType === "COMPANY" ? "Driver pay" : "Owner-operator share", s.companyPnl.driverPay, "−"],
              ["Fuel", s.companyPnl.fuel, "−"],
              ["Expenses & maintenance", s.companyPnl.expenses, "−"],
              ["Company net", s.companyPnl.net, "="],
            ].map(([l, v, op], i) => (
              <div key={l} className={`rounded-[12px] p-3 ${i === 4 ? (Number(v) < 0 ? "bg-destructive/10" : "bg-primary text-primary-foreground") : "bg-accent"}`}>
                <p className="text-[11px] opacity-70">
                  {op} {l}
                </p>
                <p className="mt-1 text-[18px] tabular-nums">{money(v!)}</p>
              </div>
            ))}
          </div>
          {s.companyPnl.perMile ? <p className="mt-2 text-[12px] text-muted-foreground">{money(s.companyPnl.perMile)} net per mile driven</p> : null}
        </section>
      ) : null}

      <div className="mb-2 mt-8 flex items-center justify-between gap-2">
        <h2 className="text-[15px]">Loads</h2>
        {draft ? (
          <Button
            variant="ghost"
            className="no-print rounded-[10px] bg-card"
            disabled={fetchLoads.isPending}
            onClick={() => fetchLoads.mutate()}
          >
            {fetchLoads.isPending ? "Fetching…" : "Fetch loads"}
          </Button>
        ) : null}
      </div>
      <div className="overflow-x-auto rounded-[16px] bg-card p-2">
        <table className="w-full text-[13px]">
          <thead>
            <tr>
              {["Load #", "Broker", "Lane", "Pickup", "Miles", "Load pay", ""].map((h, i) => (
                <th key={i} className="label px-4 py-3 text-left font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.loads.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  No loads on this statement.
                </td>
              </tr>
            ) : (
              s.loads.map((l) => (
                <tr key={l.id} className="border-t border-border/70">
                  <td className="px-4 py-2.5">{l.loadNumber}</td>
                  <td className="px-4 py-2.5">{l.broker ?? "—"}</td>
                  <td className="px-4 py-2.5">{l.lane ?? "—"}</td>
                  <td className="px-4 py-2.5 tabular-nums">{l.pickupDate ? mdy(l.pickupDate) : "—"}</td>
                  <td className="px-4 py-2.5 tabular-nums">{l.loadedMiles ?? "—"}</td>
                  <td className="px-4 py-2.5 tabular-nums">{money(l.pay)}</td>
                  <td className="no-print px-4 py-2.5 text-right">
                    {draft ? (
                      <button type="button" aria-label="Remove load" onClick={() => load.mutate({ loadId: l.id, attach: false })} className="text-muted-foreground hover:text-destructive">
                        <X className="size-4" />
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {draft && s.skipped.length ? (
          <div className="no-print border-t border-border/70 px-4 py-3 text-[12px]">
            <p className="mb-1 text-muted-foreground">This driver's other loads around these dates:</p>
            <ul className="space-y-0.5">
              {s.skipped.map((k) => (
                <li key={k.id}>
                  <span className="tabular-nums">{k.loadNumber}</span>
                  <span className="text-muted-foreground">{k.date ? ` · ${mdy(k.date)}` : ""} · {k.reason}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {draft && s.candidates.length ? (
          <div className="no-print border-t border-border/70 p-3">
            <select className={inputCls} value="" onChange={(e) => e.target.value && load.mutate({ loadId: e.target.value, attach: true })}>
              <option value="">+ Add another of this driver's unsettled loads…</option>
              {s.candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      <h2 className="mb-2 mt-8 text-[15px]">Deductions and additions</h2>
      <div className="overflow-x-auto rounded-[16px] bg-card p-2">
        <table className="w-full text-[13px]">
          <tbody>
            {s.lines.length === 0 ? (
              <tr>
                <td className="px-4 py-8 text-center text-muted-foreground">None.</td>
              </tr>
            ) : (
              s.lines.map((l) => (
                <tr key={l.id} className="border-t border-border/70 first:border-0">
                  <td className="px-4 py-2.5 tabular-nums">{mdy(l.date)}</td>
                  <td className="px-4 py-2.5">{kindLabel(l.kind)}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">{l.description ?? ""}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {ADDS.has(l.kind) ? "+" : "−"}
                    {money(l.amount)}
                  </td>
                  <td className="no-print w-10 px-4 py-2.5 text-right">
                    {draft ? (
                      <button type="button" aria-label="Remove line" onClick={() => removeLine.mutate(l.id)} className="text-muted-foreground hover:text-destructive">
                        <X className="size-4" />
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {draft ? <AddLine settlementId={id} onDone={refresh} /> : null}
      </div>
      {s.status !== "DRAFT" ? <p className="mt-4 text-[12px] text-muted-foreground">This statement is locked. Unlock it to make changes.</p> : null}
    </div>
  );
}

function AddLine({ settlementId, onDone }: { settlementId: string; onDone: () => Promise<void> }) {
  const [v, setV] = useState({ kind: "FUEL", date: "", description: "", amount: "" });
  const add = useMutation({
    mutationFn: () => addLineFn({ data: { settlementId, kind: v.kind, date: v.date || null, description: v.description || null, amount: Number(v.amount) } }),
    onSuccess: async () => {
      setV({ ...v, description: "", amount: "" });
      await onDone();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not add"),
  });
  return (
    <form
      className="no-print grid gap-2 border-t border-border/70 p-3 sm:grid-cols-[1.2fr_1fr_1.6fr_1fr_auto]"
      onSubmit={(e) => {
        e.preventDefault();
        add.mutate();
      }}
    >
      <select aria-label="Type" className={inputCls} value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value })}>
        {LINE_KINDS.map(([k, l]) => (
          <option key={k} value={k}>
            {l}
          </option>
        ))}
      </select>
      <DateInput aria-label="Date"  className={inputCls} value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} />
      <input aria-label="Description" placeholder="Description" className={inputCls} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
      <input aria-label="Amount" required type="number" step="0.01" min="0.01" placeholder="Amount" className={inputCls} value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} />
      <Button type="submit" disabled={add.isPending} className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
        Add
      </Button>
    </form>
  );
}
