import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { PageTitle } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { iftaFn, setIftaMilesFn, setIftaRatesFn } from "@/features/ifta/ifta.functions";

function currentQuarter(d = new Date()) {
  return `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
}
function shiftQ(q: string, by: number) {
  const n = Number(q.slice(0, 4)) * 4 + Number(q.slice(6)) - 1 + by;
  return `${Math.floor(n / 4)}-Q${(n % 4) + 1}`;
}
const iftaQuery = (quarter: string) => queryOptions({ queryKey: ["ifta", quarter], queryFn: () => iftaFn({ data: { quarter } }), staleTime: 30_000 });

export const Route = createFileRoute("/_app/ifta")({
  validateSearch: z.object({ q: z.string().regex(/^\d{4}-Q[1-4]$/).optional() }),
  loaderDeps: ({ search }) => ({ q: search.q ?? currentQuarter() }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(iftaQuery(deps.q)),
  component: Ifta,
});

const inputCls = "rounded-[10px] border-0 bg-card px-3 py-2 text-[13px] outline-none focus:ring-2 focus:ring-ring";
const usd = (v: string | number) => Number(v).toLocaleString("en-US", { style: "currency", currency: "USD" });

/** Reads "OH 1234", "OH,1,234" or an ELD CSV with a state column and a miles column. */
function parseMiles(text: string) {
  const out = new Map<string, number>();
  const bad: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const st = line.match(/\b([A-Za-z]{2})\b/)?.[1]?.toUpperCase();
    // Drop thousands separators (4,210 → 4210), then take the first number after the state.
    const rest = line.replace(/"/g, "").replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/\b[A-Za-z]{2}\b/, " ");
    const num = rest.match(/\d+(\.\d+)?/g) ?? [];
    if (!st || !num.length) {
      if (!/state|jurisdiction|total/i.test(line)) bad.push(line);
      continue;
    }
    out.set(st, (out.get(st) ?? 0) + Math.round(Number(num[0])));
  }
  return { rows: [...out].map(([state, miles]) => ({ state, miles })), bad };
}

function Ifta() {
  const { q } = Route.useLoaderDeps();
  const { data } = useSuspenseQuery(iftaQuery(q));
  const qc = useQueryClient();
  const [truckId, setTruckId] = useState("");
  const [paste, setPaste] = useState("");
  const [rates, setRates] = useState<Record<string, string>>(() => Object.fromEntries(data.rows.map((r) => [r.state, r.rate])));
  const parsed = parseMiles(paste);
  const refresh = () => qc.invalidateQueries({ queryKey: ["ifta", q] });
  const saveMiles = useMutation({
    mutationFn: () => setIftaMilesFn({ data: { quarter: q, truckId: truckId || null, rows: parsed.rows } }),
    onSuccess: async () => {
      toast.success(`Miles saved for ${parsed.rows.length} states`);
      setPaste("");
      await refresh();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
  });
  const saveRates = useMutation({
    mutationFn: () =>
      setIftaRatesFn({
        data: { quarter: q, rows: Object.entries(rates).map(([state, v]) => ({ state, rate: v.trim() === "" ? null : Number(v) })) },
      }),
    onSuccess: async () => {
      toast.success("Rates saved");
      await refresh();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
  });
  const download = () => {
    const head = ["State", "Miles", "Taxable gallons", "Tax-paid gallons", "Net taxable gallons", "Rate", "Tax due"];
    const lines = [head, ...data.rows.map((r) => [r.state, r.miles, r.taxableGallons, r.paidGallons, r.netGallons, r.rate, r.due ?? ""])];
    lines.push(["Total", data.totalMiles, "", data.totalGallons, "", "", data.totalDue]);
    const blob = new Blob([`﻿${lines.map((l) => l.join(",")).join("\n")}`], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `mline-ifta-${q}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <PageTitle
        title="IFTA"
        note={`${q} · ${data.from} to ${data.to}. Miles come from your ELD's IFTA report; fuel comes from the fuel log.`}
        action={
          <Button variant="ghost" onClick={download} className="rounded-[10px] bg-card">
            <Download className="size-4" /> Download worksheet
          </Button>
        }
      />
      <div className="mb-3 flex items-center gap-2 text-[13px]">
        <Link to="/ifta" search={{ q: shiftQ(q, -1) }} className="rounded-[10px] bg-card px-3 py-1.5" aria-label="Previous quarter">
          ←
        </Link>
        <span className="px-2">{q}</span>
        <Link to="/ifta" search={{ q: shiftQ(q, 1) }} className="rounded-[10px] bg-card px-3 py-1.5" aria-label="Next quarter">
          →
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        {(
          [
            ["Miles", data.totalMiles.toLocaleString("en-US")],
            ["Gallons bought", Number(data.totalGallons).toLocaleString("en-US")],
            ["Fleet MPG", data.mpg ?? "—"],
            ["Tax due (net)", usd(data.totalDue)],
          ] as const
        ).map(([l, v]) => (
          <div key={l} className="rounded-[16px] bg-card p-5">
            <p className="text-[14px]">{l}</p>
            <p className="display mt-4 text-[28px] leading-none">{v}</p>
          </div>
        ))}
      </div>

      {data.fuelWithoutState || data.missingRates.length || !data.totalMiles ? (
        <ul className="mt-3 space-y-1 rounded-[12px] bg-destructive/10 p-3 text-[13px]">
          {!data.totalMiles ? <li>No miles entered for this quarter yet. Paste them from your ELD below.</li> : null}
          {data.fuelWithoutState ? (
            <li>
              {data.fuelWithoutState.count} fuel purchases ({data.fuelWithoutState.gallons} gal) have no state. Add the state on the{" "}
              <Link to="/money" search={{ tab: "fuel", year: Number(q.slice(0, 4)) }} className="underline">
                fuel log
              </Link>
              .
            </li>
          ) : null}
          {data.missingRates.length ? <li>Tax rate missing for: {data.missingRates.join(", ")}.</li> : null}
        </ul>
      ) : null}

      <div className="mt-3 overflow-x-auto rounded-[16px] bg-card p-2">
        <table className="w-full text-[13px]">
          <thead>
            <tr>
              {["State", "Miles", "Taxable gal", "Tax-paid gal", "Net gal", "Rate ($/gal)", "Tax due"].map((h) => (
                <th key={h} className="label px-4 py-3 text-left font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                  No miles or fuel for this quarter.
                </td>
              </tr>
            ) : (
              data.rows.map((r) => (
                <tr key={r.state} className="border-t border-border/70 tabular-nums">
                  <td className="px-4 py-2">{r.state}</td>
                  <td className="px-4 py-2">{r.miles.toLocaleString("en-US")}</td>
                  <td className="px-4 py-2">{r.taxableGallons}</td>
                  <td className="px-4 py-2">{r.paidGallons}</td>
                  <td className={`px-4 py-2 ${Number(r.netGallons) < 0 ? "text-primary" : ""}`}>{r.netGallons}</td>
                  <td className="px-4 py-1">
                    <input
                      inputMode="decimal"
                      aria-label={`${r.state} rate`}
                      value={rates[r.state] ?? ""}
                      onChange={(e) => setRates((x) => ({ ...x, [r.state]: e.target.value }))}
                      className={`${inputCls} w-24 bg-secondary`}
                    />
                  </td>
                  <td className={`px-4 py-2 ${r.due && Number(r.due) < 0 ? "text-primary" : ""}`}>{r.due == null ? "—" : usd(r.due)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {data.rows.length ? (
          <div className="flex items-center justify-between gap-2 border-t border-border/70 p-3 text-[12px] text-muted-foreground">
            <span>Negative = credit (you bought more fuel there than you burned). Rates are on the IFTA rate table for the quarter.</span>
            <Button size="sm" disabled={saveRates.isPending} onClick={() => saveRates.mutate()} className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
              Save rates
            </Button>
          </div>
        ) : null}
      </div>

      <section className="mt-6 rounded-[16px] bg-card p-5">
        <p className="text-[15px]">Enter miles by state</p>
        <p className="mt-1 text-[12px] text-muted-foreground">
          Paste your ELD's IFTA (miles by state) report, one state per line, like "OH 4,210". Saving replaces the miles already entered for that truck in {q}.
        </p>
        <div className="mt-3 grid gap-3 md:grid-cols-[220px_1fr]">
          <label className="space-y-1">
            <span className="block text-[12px] text-muted-foreground">Truck</span>
            <select value={truckId} onChange={(e) => setTruckId(e.target.value)} className={`${inputCls} w-full bg-secondary`}>
              <option value="">Whole fleet (one total)</option>
              {data.trucks.map((t) => (
                <option key={t.id} value={t.id}>
                  Truck {t.unit}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="block text-[12px] text-muted-foreground">Miles by state</span>
            <textarea rows={6} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={"OH 4210\nPA 1875\nIN 930"} className={`${inputCls} w-full bg-secondary font-mono`} />
          </label>
        </div>
        {paste.trim() ? (
          <p className="mt-2 text-[12px] text-muted-foreground">
            Read {parsed.rows.length} states, {parsed.rows.reduce((a, r) => a + r.miles, 0).toLocaleString("en-US")} miles
            {parsed.bad.length ? `. Skipped ${parsed.bad.length} line(s): ${parsed.bad.slice(0, 3).join(" | ")}` : ""}
          </p>
        ) : null}
        <div className="mt-3 flex justify-end">
          <Button disabled={!parsed.rows.length || saveMiles.isPending} onClick={() => saveMiles.mutate()} className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
            Save miles
          </Button>
        </div>
        {data.entries.length ? (
          <p className="mt-3 text-[12px] text-muted-foreground">
            Entered: {[...new Set(data.entries.map((e) => (e.truck ? `Truck ${e.truck}` : "Fleet total")))].join(", ")}
          </p>
        ) : null}
      </section>
    </>
  );
}
