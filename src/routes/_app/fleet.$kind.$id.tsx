import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { mdy } from "@/lib/dates";
import { ArrowLeft, Plus, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { canWrite } from "@/features/auth/roles";
import { INSPECTION_RESULTS, INSPECTION_TYPES } from "@/features/drivers/checklists";
import { Docs } from "@/features/drivers/components/Docs";
import { addInspectionFn, deleteInspectionFn, unitFn } from "@/features/drivers/drivers.functions";

const unitQuery = (kind: "truck" | "trailer", id: string) => queryOptions({ queryKey: ["unit", kind, id], queryFn: () => unitFn({ data: { kind, id } }), staleTime: 10_000 });

export const Route = createFileRoute("/_app/fleet/$kind/$id")({
  params: { parse: (p) => ({ kind: (p.kind === "trailer" ? "trailer" : "truck") as "truck" | "trailer", id: p.id }), stringify: (p) => p },
  loader: ({ context, params }) => context.queryClient.ensureQueryData(unitQuery(params.kind, params.id)),
  component: UnitPage,
});

const inputCls = "w-full rounded-[10px] border-0 bg-card px-3 py-2 text-[13px] outline-none focus:ring-2 focus:ring-ring";
const RESULT_TONE: Record<string, string> = { PASS: "bg-primary text-primary-foreground", DEFECTS: "bg-secondary", OOS: "bg-destructive/15 text-destructive" };
const label = (list: readonly (readonly [string, string])[], v: string) => list.find((x) => x[0] === v)?.[1] ?? v;

function UnitPage() {
  const { kind, id } = Route.useParams();
  const { user } = Route.useRouteContext();
  const { data: u } = useSuspenseQuery(unitQuery(kind, id));
  const qc = useQueryClient();
  const writer = canWrite(user.role) && user.role !== "DRIVER";
  const [adding, setAdding] = useState(false);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["unit", kind, id] });
    void qc.invalidateQueries({ queryKey: ["records"] });
    void qc.invalidateQueries({ queryKey: ["compliance"] });
  };
  const del = useMutation({ mutationFn: (iid: string) => deleteInspectionFn({ data: { id: iid } }), onSuccess: refresh });

  return (
    <div className="mx-auto max-w-5xl">
      <Link to="/fleet" search={{ tab: kind }} className="mb-6 inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Fleet
      </Link>
      <div className="glow flex flex-wrap items-end justify-between gap-4 rounded-[16px] bg-card p-6">
        <div>
          <p className="label">{kind === "truck" ? "Truck" : "Trailer"}</p>
          <h1 className="display mt-2 text-[44px] leading-none">{u.unit}</h1>
          <p className="mt-3 text-[13px] text-muted-foreground">
            Next inspection due {u.annualInspection ?? "—"} · Registration {u.registrationExpires ?? "—"} · {u.status.toLowerCase().replace(/_/g, " ")}
          </p>
        </div>
        {writer ? (
          <Button onClick={() => setAdding(true)} className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
            Log inspection <Plus className="size-4" />
          </Button>
        ) : null}
      </div>

      <h2 className="mb-2 mt-8 text-[20px] font-light">Inspection history</h2>
      <div className="overflow-x-auto rounded-[16px] bg-card p-2">
        <table className="w-full text-[13px]">
          <thead>
            <tr>
              {["Date", "Type", "Result", "Where / who", "Report #", "Defects", "Documents", ""].map((h, i) => (
                <th key={i} className="label px-4 py-3 text-left font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {u.inspections.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                  No inspections logged yet.
                </td>
              </tr>
            ) : (
              u.inspections.map((i) => (
                <tr key={i.id} className="border-t border-border/70 align-top">
                  <td className="px-4 py-3 tabular-nums">{mdy(i.date)}</td>
                  <td className="px-4 py-3">
                    {label(INSPECTION_TYPES, i.type)}
                    {i.level ? ` · Level ${i.level}` : ""}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 ${RESULT_TONE[i.result] ?? ""}`}>{label(INSPECTION_RESULTS, i.result)}</span>
                  </td>
                  <td className="px-4 py-3">{[i.location, i.inspector].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="px-4 py-3">{i.reportNo ?? "—"}</td>
                  <td className="max-w-[240px] px-4 py-3 text-muted-foreground">{i.defects ?? "—"}</td>
                  <td className="px-4 py-3">
                    <Docs docs={i.docs} target={{ inspectionId: i.id }} canUpload={writer} onUploaded={refresh} />
                  </td>
                  <td className="px-4 py-3">
                    {writer ? (
                      <button type="button" aria-label="Delete inspection" onClick={() => del.mutate(i.id)} className="text-muted-foreground hover:text-destructive">
                        <X className="size-4" />
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[12px] text-muted-foreground">
        A passed annual or PM inspection sets the next one due: every 4 months for owner-operator units, every 12 months for company units. An out-of-service result marks the unit out of service.
      </p>

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="rounded-[16px] border-0 bg-background sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="display text-[28px]">Log inspection</DialogTitle>
          </DialogHeader>
          {adding ? (
            <InspectionForm
              kind={kind}
              unitId={id}
              onDone={() => {
                setAdding(false);
                refresh();
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function InspectionForm({ kind, unitId, onDone }: { kind: "truck" | "trailer"; unitId: string; onDone: () => void }) {
  const [v, setV] = useState({ date: new Date().toISOString().slice(0, 10), type: "ANNUAL", result: "PASS", level: "", location: "", inspector: "", reportNo: "", defects: "", notes: "" });
  const [file, setFile] = useState<File | null>(null);
  const save = useMutation({
    mutationFn: async () => {
      const { id } = await addInspectionFn({
        data: { kind, unitId, ...v, level: v.level || null, location: v.location || null, inspector: v.inspector || null, reportNo: v.reportNo || null, defects: v.defects || null, notes: v.notes || null },
      });
      if (file) {
        const { uploadFn } = await import("@/features/compliance/compliance.functions");
        const fd = new FormData();
        fd.set("inspectionId", id);
        fd.set("file", file);
        await uploadFn({ data: fd });
      }
    },
    onSuccess: () => {
      toast.success("Inspection logged");
      onDone();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
  });
  const f = (k: keyof typeof v, l: string, type = "text") => (
    <label className="block space-y-1">
      <span className="text-[12px] text-muted-foreground">{l}</span>
      <input type={type} className={inputCls} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
    </label>
  );
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        {f("date", "Date", "date")}
        <label className="block space-y-1">
          <span className="text-[12px] text-muted-foreground">Type</span>
          <select className={inputCls} value={v.type} onChange={(e) => setV({ ...v, type: e.target.value })}>
            {INSPECTION_TYPES.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-[12px] text-muted-foreground">Result</span>
          <select className={inputCls} value={v.result} onChange={(e) => setV({ ...v, result: e.target.value })}>
            {INSPECTION_RESULTS.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {v.type === "ROADSIDE" ? f("level", "CVSA level (1–6)") : null}
        {f("location", "Location / shop")}
        {f("inspector", "Inspector")}
        {f("reportNo", "Report #")}
      </div>
      <label className="block space-y-1">
        <span className="text-[12px] text-muted-foreground">Defects / violations</span>
        <textarea rows={2} className={inputCls} value={v.defects} onChange={(e) => setV({ ...v, defects: e.target.value })} />
      </label>
      <label className="block space-y-1">
        <span className="text-[12px] text-muted-foreground">Report (PDF or photo)</span>
        <input type="file" accept="application/pdf,image/*" className="text-[12px]" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <div className="flex justify-end">
        <Button type="submit" disabled={save.isPending} className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
          {save.isPending ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}
