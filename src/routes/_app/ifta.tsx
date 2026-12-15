import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { PageTitle } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { iftaFn, setIftaMilesFn, setIftaRatesFn } from "@/features/ifta/ifta.functions";

/** Current quarter in the office's time zone (Eastern), not UTC. */
function currentQuarter(d = new Date()) {
  const [y, m] = d.toLocaleDateString("en-CA", { timeZone: "America/New_York" }).split("-").map(Number);
  return `${y}-Q${Math.floor((m! - 1) / 3) + 1}`;
}

/** IFTA jurisdictions: US states (no DC) and Canadian provinces. */
const US = "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY";
const CA = "AB BC MB NB NL NS ON PE QC SK";
const CODES = new Set(`${US} ${CA}`.split(" "));
const NAMES: Record<string, string> = Object.fromEntries(
  "ALABAMA:AL ALASKA:AK ARIZONA:AZ ARKANSAS:AR CALIFORNIA:CA COLORADO:CO CONNECTICUT:CT DELAWARE:DE FLORIDA:FL GEORGIA:GA HAWAII:HI IDAHO:ID ILLINOIS:IL INDIANA:IN IOWA:IA KANSAS:KS KENTUCKY:KY LOUISIANA:LA MAINE:ME MARYLAND:MD MASSACHUSETTS:MA MICHIGAN:MI MINNESOTA:MN MISSISSIPPI:MS MISSOURI:MO MONTANA:MT NEBRASKA:NE NEVADA:NV NEW_HAMPSHIRE:NH NEW_JERSEY:NJ NEW_MEXICO:NM NEW_YORK:NY NORTH_CAROLINA:NC NORTH_DAKOTA:ND OHIO:OH OKLAHOMA:OK OREGON:OR PENNSYLVANIA:PA RHODE_ISLAND:RI SOUTH_CAROLINA:SC SOUTH_DAKOTA:SD TENNESSEE:TN TEXAS:TX UTAH:UT VERMONT:VT VIRGINIA:VA WASHINGTON:WA WEST_VIRGINIA:WV WISCONSIN:WI WYOMING:WY ONTARIO:ON QUEBEC:QC"
    .split(" ")
    .map((p) => p.split(":") as [string, string])
    .map(([n, c]) => [n.replace(/_/g, " "), c]),
);
/** Finds the jurisdiction on a line: a 2-letter code or a full name (longest names first, so West Virginia beats Virginia). */
function findState(line: string): { code: string; token: string } | null {
  const up = line.toUpperCase();
  for (const name of Object.keys(NAMES).sort((a, b) => b.length - a.length)) {
    if (new RegExp(`\\b${name}\\b`).test(up)) return { code: NAMES[name]!, token: name };
  }
  for (const m of up.matchAll(/\b([A-Z]{2})\b/g)) if (CODES.has(m[1]!)) return { code: m[1]!, token: m[1]! };
  return null;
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
const friendly = (e: unknown) => {
  const m = e instanceof Error ? e.message : "";
  return m.startsWith("[") || m.startsWith("{") ? "Check the numbers: rates and miles must be plain numbers." : m || "Could not save";
};
const usd = (v: string | number) => Number(v).toLocaleString("en-US", { style: "currency", currency: "USD" });

/** Reads "OH 1234", "OH,1,234" or an ELD CSV with a state column and a miles column. */
function parseMiles(text: string) {
  const out = new Map<string, number>();
  const bad: string[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // CSV or tab file: split cells first, so "OH,22,421" never reads as 22,421.
  const delim = lines.some((l) => l.includes("\t")) ? "\t" : lines.some((l) => l.split(",").length > 1 && l.split(",").some((c) => CODES.has(c.replace(/"/g, "").trim().toUpperCase()) || /state|jurisdiction/i.test(c))) ? "," : null;
  const cells = (l: string) => (delim ? l.match(delim === "," ? /("[^"]*"|[^,]*)(,|$)/g : /[^\t]*/g)!.map((c) => c.replace(/,$/, "").replace(/"/g, "").trim()).filter((c, i, a) => c !== "" || i < a.length - 1) : null);
  const header = delim ? lines.find((l) => /mile/i.test(l) && /state|jurisdiction/i.test(l)) : undefined;
  const head = header ? cells(header)! : null;
  const milesCol = head ? head.findIndex((h) => /mile/i.test(h) && !/toll|non|exempt/i.test(h)) : -1;
  const stateCol = head ? head.findIndex((h) => /state|jurisdiction/i.test(h)) : -1;
  const num = (c: string) => (/^\d{1,3}(,\d{3})+(\.\d+)?$|^\d+(\.\d+)?$/.test(c) ? Number(c.replace(/,/g, "")) : null);
  for (const line of lines) {
    if (line === header || /total/i.test(line)) continue;
    if (head && milesCol >= 0 && stateCol >= 0) {
      const c = cells(line)!;
      const st = findState(c[stateCol] ?? "")?.code;
      const m = num(c[milesCol] ?? "");
      if (st && m != null) out.set(st, (out.get(st) ?? 0) + Math.round(m));
      else bad.push(line);
      continue;
    }
    const found = findState(line);
    if (!found) {
      if (!/state|jurisdiction/i.test(line)) bad.push(line);
      continue;
    }
    // No header: the line must hold exactly one number (the miles), e.g. "OH 4,210".
    const parts = delim ? cells(line)!.filter((c) => !new RegExp(`^${found.token}$`, "i").test(c)) : [line.toUpperCase().replace(new RegExp(`\\b${found.token}\\b`), " ").trim()];
    const nums = parts.flatMap((p) => (num(p) != null ? [num(p)!] : (p.match(/\d{1,3}(,\d{3})+(\.\d+)?|\d+(\.\d+)?/g) ?? []).map((x) => Number(x.replace(/,/g, "")))));
    if (nums.length !== 1) {
      bad.push(line);
      continue;
    }
    out.set(found.code, (out.get(found.code) ?? 0) + Math.round(nums[0]!));
  }
  return { rows: [...out].map(([state, miles]) => ({ state, miles })), bad };
}

function Ifta() {
  const { q } = Route.useLoaderDeps();
  // Remount per quarter so typed rates never carry over to another quarter.
  return <Quarter key={q} q={q} />;
}

function Quarter({ q }: { q: string }) {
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
    onError: (e) => toast.error(friendly(e)),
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
    onError: (e) => toast.error(friendly(e)),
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

      <div className="grid shrink-0 gap-3 sm:grid-cols-4">
        {(
          [
            ["Miles", data.totalMiles.toLocaleString("en-US")],
            ["Gallons bought", Number(data.totalGallons).toLocaleString("en-US")],
            ["Fleet MPG", data.mpg ?? "—"],
            ["Tax due (net)", data.missingRates.length ? `${usd(data.totalDue)}*` : usd(data.totalDue)],
          ] as const
        ).map(([l, v]) => (
          <div key={l} className="rounded-[16px] bg-card p-5">
            <p className="text-[14px]">{l}</p>
            <p className="display mt-4 text-[28px] leading-none">{v}</p>
          </div>
        ))}
      </div>

      {data.fuelWithoutState || data.missingRates.length || !data.totalMiles || data.fleetIgnored ? (
        <ul className="mt-3 space-y-1 rounded-[12px] bg-destructive/10 p-3 text-[13px]">
          {data.fleetIgnored ? <li>Miles are entered both per truck and as a fleet total; only the per-truck miles are used.</li> : null}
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
          {data.missingRates.length ? <li>* Tax due is incomplete: rate missing for {data.missingRates.join(", ")}.</li> : null}
        </ul>
      ) : null}

      <div className="mt-3 shrink-0 overflow-x-auto rounded-[16px] bg-card p-2">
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
                  <td className="px-4 py-2">{Number(r.netGallons) < 0 ? `${r.netGallons} (credit)` : r.netGallons}</td>
                  <td className="px-4 py-1">
                    <input
                      inputMode="decimal"
                      aria-label={`${r.state} rate`}
                      value={rates[r.state] ?? ""}
                      onChange={(e) => setRates((x) => ({ ...x, [r.state]: e.target.value }))}
                      className={`${inputCls} w-24 bg-secondary`}
                    />
                  </td>
                  <td className="px-4 py-2">{r.due == null ? "rate needed" : Number(r.due) < 0 ? `${usd(r.due)} (credit)` : usd(r.due)}</td>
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

      <section className="mt-6 shrink-0 rounded-[16px] bg-card p-5">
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
            {parsed.bad.length ? `. Skipped ${parsed.bad.length} unclear line(s), add a header row with State and Miles: ${parsed.bad.slice(0, 3).join(" | ")}` : ""}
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
