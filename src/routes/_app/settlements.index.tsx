import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { Suspense, useState } from "react";
import { toast } from "sonner";

import { PageTitle } from "@/components/layout/AppShell";
import { SplitView } from "@/components/layout/SplitView";
import { money, STATUS_TONE } from "@/features/settlements/format";

import { StatementView } from "./settlements.$id";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createSettlementFn } from "@/features/settlements/settlements.functions";
import { settlementsQuery } from "@/features/settlements/settlements.query";

export const Route = createFileRoute("/_app/settlements/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(settlementsQuery()),
  component: Settlements,
});

export { money, STATUS_TONE } from "@/features/settlements/format";
const inputCls = "w-full rounded-[10px] border-0 bg-card px-3 py-2 text-[14px] outline-none focus:ring-2 focus:ring-ring";

function Settlements() {
  const { data } = useSuspenseQuery(settlementsQuery());
  const { user } = Route.useRouteContext();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const sel = data.rows.find((r) => r.id === selected);
  const office = user.role === "OWNER" || user.role === "OFFICE";
  return (
    <>
      <PageTitle
        title="Settlements"
        note={user.role === "DRIVER" ? "Your pay statements." : "Driver pay statements. Approving one locks it."}
        action={
          office ? (
            <Button onClick={() => setOpen(true)} className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
              New settlement <Plus className="size-4" />
            </Button>
          ) : null
        }
      />
      <SplitView
        id="settlements"
        title={sel ? `S-${sel.number} · ${sel.driver}` : undefined}
        onClose={() => setSelected(null)}
        right={
          selected ? (
            <Suspense fallback={<p className="py-8 text-center text-[13px] text-muted-foreground">Loading…</p>}>
              <StatementView key={selected} id={selected} role={user.role} embedded onDeleted={() => setSelected(null)} />
            </Suspense>
          ) : null
        }
        left={
      <div className="overflow-x-auto rounded-[16px] bg-card p-2">
        <table className="w-full text-[13px]">
          <thead>
            <tr>
              {["#", "Driver", "Period", "Pay date", "Loads", "Gross", "Last period", "Net pay", "Status"].map((h) => (
                <th key={h} className="label px-4 py-3 text-left font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-12 text-center text-muted-foreground">
                  No statements yet.
                </td>
              </tr>
            ) : (
              data.rows.map((s) => (
                <tr key={s.id} onClick={() => setSelected(s.id)} className={`cursor-pointer border-t border-border/70 hover:bg-accent/60 ${selected === s.id ? "bg-secondary" : ""}`}>
                  <td className="px-4 py-3">
                    <Link to="/settlements/$id" params={{ id: s.id }} className="underline-offset-2 hover:underline">
                      S-{s.number}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{s.driver}</td>
                  <td className="px-4 py-3 tabular-nums">{s.period}</td>
                  <td className="px-4 py-3 tabular-nums">{s.payDate ?? "—"}</td>
                  <td className="px-4 py-3">{s.loads}</td>
                  <td className="px-4 py-3 tabular-nums">{money(s.gross)}</td>
                  <td className="px-4 py-3 tabular-nums text-muted-foreground">
                    {s.previousGross == null ? "—" : money(s.previousGross)}
                    {s.previousGross != null ? (
                      <span className={`ml-1 ${Number(s.gross) >= Number(s.previousGross) ? "" : "text-destructive"}`}>
                        {Number(s.gross) >= Number(s.previousGross) ? "▲" : "▼"}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 tabular-nums font-medium">{money(s.net)}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 ${STATUS_TONE[s.status]}`}>{s.status.toLowerCase()}</span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
        }
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-[16px] border-0 bg-background sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="display text-[28px]">New settlement</DialogTitle>
          </DialogHeader>
          {open ? <NewForm drivers={data.drivers} /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}

/** Suggest the last full period: Mon–Sun weekly, or two weeks ending last Sunday; paid the next Monday/Friday. */
function suggest(period: string) {
  const now = new Date();
  const lastSunday = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 7) % 7 || 7)));
  const start = new Date(lastSunday);
  start.setUTCDate(start.getUTCDate() - (period === "WEEKLY" ? 6 : 13));
  const pay = new Date(lastSunday);
  pay.setUTCDate(pay.getUTCDate() + (period === "WEEKLY" ? 5 : 1));
  return { periodStart: iso(start), periodEnd: iso(lastSunday), payDate: iso(pay) };
}

function NewForm({ drivers }: { drivers: { id: string; label: string; period: string }[] }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [driverId, setDriverId] = useState("");
  const [v, setV] = useState(() => suggest("WEEKLY"));
  const create = useMutation({
    mutationFn: () => createSettlementFn({ data: { driverId, ...v } }),
    onSuccess: async ({ id }) => {
      await qc.invalidateQueries({ queryKey: ["settlements"] });
      await qc.invalidateQueries({ queryKey: ["records", "load"] });
      await navigate({ to: "/settlements/$id", params: { id } });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not create"),
  });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate();
      }}
    >
      <label className="block space-y-1">
        <span className="text-[12px] text-muted-foreground">Driver *</span>
        <select
          required
          className={inputCls}
          value={driverId}
          onChange={(e) => {
            setDriverId(e.target.value);
            setV(suggest(drivers.find((d) => d.id === e.target.value)?.period ?? "WEEKLY"));
          }}
        >
          <option value="">—</option>
          {drivers.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        {(["periodStart", "periodEnd"] as const).map((k) => (
          <label key={k} className="block space-y-1">
            <span className="text-[12px] text-muted-foreground">{k === "periodStart" ? "Period from" : "to"}</span>
            <input type="date" required className={inputCls} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
          </label>
        ))}
      </div>
      <label className="block space-y-1">
        <span className="text-[12px] text-muted-foreground">Pay date</span>
        <input type="date" className={inputCls} value={v.payDate} onChange={(e) => setV({ ...v, payDate: e.target.value })} />
      </label>
      <p className="text-[12px] text-muted-foreground">Loads delivered in the period and not yet settled are added. For drivers paid after the customer pays, only paid loads count. You can add or remove loads next.</p>
      <div className="flex justify-end">
        <Button type="submit" disabled={create.isPending} className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
          {create.isPending ? "Creating…" : "Create draft"}
        </Button>
      </div>
    </form>
  );
}
