import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { DateInput } from "@/components/ui/date-input";
import { mdy } from "@/lib/dates";
import { ArrowLeft, Check } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { canWrite } from "@/features/auth/roles";
import { kindLabel } from "@/features/compliance/kinds";
import { STAGE_LABEL, type Phase } from "@/features/drivers/checklists";
import { Docs } from "@/features/drivers/components/Docs";
import { driverDetailFn, finishPhaseFn, setTaskFn, startPhaseFn } from "@/features/drivers/drivers.functions";

const driverQuery = (id: string) => queryOptions({ queryKey: ["driver", id], queryFn: () => driverDetailFn({ data: { id } }), staleTime: 10_000 });

export const Route = createFileRoute("/_app/drivers/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(driverQuery(params.id)),
  component: DriverPage,
});

type D = Awaited<ReturnType<typeof driverDetailFn>>;
const inputCls = "rounded-[10px] border-0 bg-card px-3 py-2 text-[13px] outline-none focus:ring-2 focus:ring-ring";
const money = (v: string) => Number(v).toLocaleString("en-US", { style: "currency", currency: "USD" });

function DriverPage() {
  const { id } = Route.useParams();
  const { user } = Route.useRouteContext();
  const { data: d } = useSuspenseQuery(driverQuery(id));
  const qc = useQueryClient();
  const writer = canWrite(user.role) && user.role !== "DRIVER";
  const [offboard, setOffboard] = useState(false);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["driver", id] });
    void qc.invalidateQueries({ queryKey: ["records"] });
    void qc.invalidateQueries({ queryKey: ["compliance"] });
  };
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong");
  const start = useMutation({ mutationFn: (v: { phase: Phase; date?: string; reason?: string }) => startPhaseFn({ data: { driverId: id, ...v } }), onSuccess: refresh, onError: fail });
  const finish = useMutation({ mutationFn: (phase: Phase) => finishPhaseFn({ data: { driverId: id, phase } }), onSuccess: refresh, onError: fail });

  return (
    <div className="mx-auto max-w-5xl">
      <Link to="/drivers" className="mb-6 inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Drivers
      </Link>

      <div className="glow rounded-[16px] bg-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="label">{d.type === "OWNER_OPERATOR" ? "Owner-operator" : "Company driver"}</p>
            <h1 className="display mt-2 text-[44px] leading-none">{d.name}</h1>
            <p className="mt-3 text-[13px] text-muted-foreground">
              {[d.phone, d.email, d.truck ? `Truck ${d.truck.unit}` : null, d.pay].filter(Boolean).join(" · ")}
            </p>
            <p className="mt-1 text-[12px] text-muted-foreground">
              {d.hiredOn ? `Hired ${mdy(d.hiredOn)}` : ""}
              {d.terminatedOn ? ` · Last day ${mdy(d.terminatedOn)}${d.terminationReason ? ` (${d.terminationReason})` : ""}` : ""}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <span className="rounded-full bg-primary px-3 py-1 text-[12px] text-primary-foreground">{STAGE_LABEL[d.stage]}</span>
            {writer ? (
              <div className="flex flex-wrap justify-end gap-2">
                {!d.phases.some((p) => p.phase === "ONBOARD") && (d.stage === "ACTIVE" || d.stage === "APPLICANT") ? (
                  <Button variant="ghost" className="rounded-[10px] bg-accent" onClick={() => start.mutate({ phase: "ONBOARD" })}>
                    Start onboarding checklist
                  </Button>
                ) : null}
                {d.stage !== "OFFBOARDING" && d.stage !== "TERMINATED" ? (
                  <Button variant="ghost" className="rounded-[10px] bg-accent text-destructive" onClick={() => setOffboard(true)}>
                    Offboard driver
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-4">
          {[
            ["CDL expires", d.cdlExpires ?? "—"],
            ["Medical card expires", d.medicalExpires ?? "—"],
            ["Loads", String(d.loads)],
            ["Statements", String(d.settlements.length)],
          ].map(([l, v]) => (
            <div key={l} className="rounded-[12px] bg-accent p-4">
              <p className="text-[12px] text-muted-foreground">{l}</p>
              <p className="mt-1 text-[18px] tabular-nums">{v}</p>
            </div>
          ))}
        </div>
      </div>

      {d.phases.map((p) => (
        <Checklist
          key={p.phase}
          p={p}
          writer={writer}
          refresh={refresh}
          onFinish={() => finish.mutate(p.phase)}
          finished={(p.phase === "ONBOARD" && d.stage !== "ONBOARDING" && d.stage !== "APPLICANT") || (p.phase === "OFFBOARD" && d.stage === "TERMINATED")}
        />
      ))}

      <div className="mt-8 grid gap-3 lg:grid-cols-2">
        <section className="rounded-[16px] bg-card p-5">
          <p className="text-[15px]">Other compliance</p>
          {d.compliance.length === 0 ? (
            <p className="mt-3 text-[13px] text-muted-foreground">Nothing tracked. Add drug tests, MVRs and more on the Compliance page.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border/70 text-[13px]">
              {d.compliance.map((c) => (
                <li key={c.id} className="flex justify-between py-2">
                  <span>
                    {kindLabel("DRIVER", c.kind)}
                    {c.notes ? <span className="text-muted-foreground"> · {c.notes}</span> : null}
                  </span>
                  <span className="tabular-nums">{mdy(c.dueDate)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-[16px] bg-card p-5">
          <p className="text-[15px]">Recent statements</p>
          {d.settlements.length === 0 ? (
            <p className="mt-3 text-[13px] text-muted-foreground">No statements yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border/70 text-[13px]">
              {d.settlements.map((s) => (
                <li key={s.id} className="flex justify-between py-2">
                  <Link to="/settlements/$id" params={{ id: s.id }} className="hover:underline">
                    S-{s.number} · {mdy(s.periodEnd)}
                  </Link>
                  <span className="tabular-nums">
                    {money(s.net)} <span className="text-muted-foreground">· {s.status.toLowerCase()}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <Dialog open={offboard} onOpenChange={setOffboard}>
        <DialogContent className="rounded-[16px] border-0 bg-background sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="display text-[28px]">Offboard {d.name}</DialogTitle>
          </DialogHeader>
          <OffboardForm
            onSubmit={(v) => {
              start.mutate({ phase: "OFFBOARD", ...v });
              setOffboard(false);
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function OffboardForm({ onSubmit }: { onSubmit: (v: { date: string; reason: string }) => void }) {
  const [v, setV] = useState({ date: new Date().toISOString().slice(0, 10), reason: "" });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(v);
      }}
    >
      <label className="block space-y-1">
        <span className="text-[12px] text-muted-foreground">Last day</span>
        <DateInput  required className={`${inputCls} w-full`} value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} />
      </label>
      <label className="block space-y-1">
        <span className="text-[12px] text-muted-foreground">Reason (quit, terminated, lease ended…)</span>
        <input className={`${inputCls} w-full`} value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} />
      </label>
      <p className="text-[12px] text-muted-foreground">This starts the offboarding checklist. The driver stays active until you finish it.</p>
      <div className="flex justify-end">
        <Button type="submit" className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
          Start offboarding
        </Button>
      </div>
    </form>
  );
}

function Checklist({ p, writer, refresh, onFinish, finished }: { p: D["phases"][number]; writer: boolean; refresh: () => void; onFinish: () => void; finished: boolean }) {
  const groups = [...new Set(p.steps.map((s) => s.group))];
  const pct = Math.round((p.done / p.total) * 100);
  return (
    <section className="mt-8">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[20px] font-light">{p.phase === "ONBOARD" ? "Onboarding" : "Offboarding"}</h2>
          <p className="text-[12px] text-muted-foreground">
            {p.done} of {p.total} done
          </p>
        </div>
        {writer && !finished ? (
          <Button onClick={onFinish} disabled={p.done < p.total} title={p.done < p.total ? "Finish every step first" : undefined} className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
            {p.phase === "ONBOARD" ? "Mark cleared to drive" : "Finish offboarding"}
          </Button>
        ) : null}
      </div>
      <div className="mb-3 h-2 overflow-hidden rounded-full bg-card">
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
      <div className="space-y-3">
        {groups.map((g) => (
          <div key={g} className="rounded-[16px] bg-card p-2">
            <p className="label px-3 pb-1 pt-2">{g}</p>
            {p.steps
              .filter((s) => s.group === g)
              .map((s) => (
                <StepRow key={s.key} s={s} writer={writer} refresh={refresh} />
              ))}
          </div>
        ))}
      </div>
    </section>
  );
}

function StepRow({ s, writer, refresh }: { s: D["phases"][number]["steps"][number]; writer: boolean; refresh: () => void }) {
  const [exp, setExp] = useState(s.expiresOn ?? "");
  const set = useMutation({
    mutationFn: (done: boolean) => setTaskFn({ data: { taskId: s.taskId!, done, expiresOn: s.expires ? exp || null : undefined } }),
    onSuccess: refresh,
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
  });
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[10px] px-3 py-2 hover:bg-accent/50">
      <button
        type="button"
        disabled={!writer || !s.taskId}
        aria-label={s.doneOn ? "Mark not done" : "Mark done"}
        onClick={() => set.mutate(!s.doneOn)}
        className={`grid size-6 shrink-0 place-items-center rounded-[7px] ${s.doneOn ? "bg-primary text-primary-foreground" : "bg-accent"}`}
      >
        {s.doneOn ? <Check className="size-4" /> : null}
      </button>
      <div className="min-w-0 flex-1">
        <p className={`text-[13px] ${s.doneOn ? "text-muted-foreground line-through decoration-1" : ""}`}>{s.label}</p>
        <p className="text-[11px] text-faint">
          {s.rule ? `49 CFR ${s.rule}` : ""}
          {s.doneOn ? `${s.rule ? " · " : ""}done ${mdy(s.doneOn)}` : ""}
        </p>
      </div>
      {s.expires ? (
        <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          {s.key === "dq_retention" ? "Keep until" : "Expires"}
          <DateInput
            
            disabled={!writer}
            className={inputCls}
            value={exp}
            onChange={(e) => setExp(e.target.value)}
            onBlur={() => exp !== (s.expiresOn ?? "") && s.taskId && setTaskFn({ data: { taskId: s.taskId, done: !!s.doneOn, expiresOn: exp || null } }).then(refresh)}
          />
        </label>
      ) : null}
      {s.taskId && (s.doc || s.docs.length) ? <Docs docs={s.docs} target={{ taskId: s.taskId }} canUpload={writer} onUploaded={refresh} /> : null}
    </div>
  );
}
