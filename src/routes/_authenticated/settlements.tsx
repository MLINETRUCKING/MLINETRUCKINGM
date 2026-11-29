import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader, SiteFooter, PageHeading } from "@/components/tms/Chrome";
import { DownloadDocLink } from "@/components/tms/PrintDoc";
import { RowButton, selectClass } from "@/components/tms/RecordForm";
import { useContainerWidth } from "@/hooks/use-container-width";
import { money, type DeductionLine, type Settlement } from "@/lib/tms/data";
import {
  QUICK_DEDUCTIONS,
  addDays,
  computeSettlement,
  currentMonday,
  driverTypeOf,
  loadGross,
  mondayOf,
  naturalWeek,
  payMathLabel,
  periodEndOf,
  periodLabel,
  settlementWeek,
  weeksPerPeriod,
} from "@/lib/tms/pay";
import { today, useTms } from "@/lib/tms/store";

export const Route = createFileRoute("/_authenticated/settlements")({
  head: () => ({
    meta: [
      { title: "Driver settlements | M-LINE LINK OPERATION Operations Console" },
      {
        name: "description",
        content:
          "Build Monday-to-Sunday driver settlements: loads in the pay period, percentage pay math, fuel and custom deductions, and the net check amount.",
      },
      { property: "og:title", content: "Driver settlements | M-LINE LINK OPERATION" },
      {
        property: "og:description",
        content: "Weekly and biweekly settlements with pay math, deductions, and net pay.",
      },
    ],
  }),
  component: Settlements,
});

const uid = () => Math.random().toString(36).slice(2, 9);

function Settlements() {
  const { state, add, update, remove } = useTms();
  const { employees, loads, expenses, settlements } = state;
  const { ref, width, mid, wide } = useContainerWidth<HTMLDivElement>();

  const drivers = employees.filter((e) => e.status === "Active" || true);
  const [driverId, setDriverId] = useState(drivers[0]?.id ?? "");
  const driver = employees.find((e) => e.id === driverId);
  const [start, setStart] = useState(() => addDays(currentMonday(), -7));
  const [weeks, setWeeks] = useState(1);
  const [deductions, setDeductions] = useState<DeductionLine[]>([]);
  const [prefilled, setPrefilled] = useState("");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");

  const periodWeeks = driver ? weeksPerPeriod(driver) : weeks;
  const effWeeks = periodWeeks;
  const end = periodEndOf(start, effWeeks);

  // Pre-fill this driver's fixed recurring deductions once per driver/period.
  const key = `${driverId}:${start}:${effWeeks}`;
  if (driver && prefilled !== key) {
    setPrefilled(key);
    setDeductions(
      (driver.fixedDeductions ?? []).map((d) => ({
        id: uid(),
        label: d.label,
        amount: d.amount,
      })),
    );
  }

  const driverLoads = useMemo(
    () => (driver ? loads.filter((l) => l.driver === driver.name) : []),
    [loads, driver],
  );

  const inPeriod = driverLoads.filter((l) => {
    const w = settlementWeek(l);
    return !!w && w >= start && w <= end;
  });
  const nearby = driverLoads.filter((l) => {
    const w = settlementWeek(l);
    if (!w) return false;
    return (w < start && w >= addDays(start, -14)) || (w > end && w <= addDays(end, 14));
  });

  const draft: Settlement | null = driver
    ? {
        id: "draft",
        employeeId: driver.id,
        driverName: driver.name,
        periodStart: start,
        periodEnd: end,
        weeks: effWeeks,
        loadIds: inPeriod.map((l) => l.id),
        deductions,
        status: "Open",
        createdAt: today(),
      }
    : null;

  const totals = draft && driver ? computeSettlement(draft, driver, loads, expenses) : null;

  function addDeduction(lbl: string, amt: number) {
    setDeductions((d) => [...d, { id: uid(), label: lbl, amount: amt }]);
  }

  function saveSettlement() {
    if (!draft || !driver) return;
    add("settlements", {
      ...draft,
      id: `S-${Date.now().toString().slice(-8)}`,
      createdAt: today(),
    });
  }

  const cols = wide ? "grid-cols-[1.6fr_1fr]" : "grid-cols-1";

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main ref={ref} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <PageHeading
          title="Driver settlements"
          note={`Pay periods run Monday through Sunday. ${settlements.length} settlement${settlements.length === 1 ? "" : "s"} on file.`}
        />

        {employees.length === 0 ? (
          <p className="panel mt-4 px-4 py-6 text-[13px] text-muted-foreground">
            Add a driver on the Employees page first — pay type and percentage live there.
          </p>
        ) : null}

        <section className="panel mt-4 px-3 py-3">
          <div className={`flex ${mid ? "flex-row items-end" : "flex-col"} flex-wrap gap-2`}>
            <label className="text-[12px]">
              <span className="label block">Driver</span>
              <select
                value={driverId}
                onChange={(e) => setDriverId(e.target.value)}
                className={`${selectClass} mt-1 min-w-[11rem]`}
              >
                <option value="">Select driver</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} — {driverTypeOf(e)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[12px]">
              <span className="label block">Week starting (Monday)</span>
              <input
                type="date"
                value={start}
                onChange={(e) => setStart(mondayOf(e.target.value))}
                className={`${selectClass} mt-1`}
              />
            </label>
            <button
              type="button"
              onClick={() => setStart(addDays(start, -7 * effWeeks))}
              className="rounded-sm border border-input px-2.5 py-1.5 text-[12px] hover:bg-muted"
            >
              ← Previous
            </button>
            <button
              type="button"
              onClick={() => setStart(addDays(start, 7 * effWeeks))}
              className="rounded-sm border border-input px-2.5 py-1.5 text-[12px] hover:bg-muted"
            >
              Next →
            </button>
            <p className="text-[12px] text-muted-foreground">
              {periodLabel(start, effWeeks)} ·{" "}
              {driver
                ? `${driver.payFrequency ?? "Weekly"} — ${effWeeks} closed week${effWeeks > 1 ? "s" : ""}`
                : "—"}
            </p>
          </div>
        </section>

        {driver && totals ? (
          <div className={`mt-4 grid gap-4 ${cols}`}>
            <div className="space-y-4">
              <section className="panel overflow-x-auto">
                <header className="flex items-center justify-between gap-3 border-b border-border bg-subtle px-3 py-2">
                  <h2 className="label">Loads in this period</h2>
                  <span className="text-[12px] text-muted-foreground">
                    {payMathLabel(driver)}
                  </span>
                </header>
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-b border-border text-left">
                      <th className="px-3 py-2 font-medium">Load</th>
                      <th className="px-3 py-2 font-medium">Delivered</th>
                      <th className="px-3 py-2 text-right font-medium">Gross</th>
                      <th className="px-3 py-2 text-right font-medium">Pay base</th>
                      <th className="px-3 py-2 text-right font-medium">Driver pay</th>
                      <th className="px-3 py-2 font-medium"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {totals.lines.map(({ load, gross, base, pay }) => (
                      <tr key={load.id} className="border-b border-border last:border-0">
                        <td className="px-3 py-2">
                          <span className="num font-semibold">{load.loadNumber || load.id}</span>
                          {load.brokerLoadNumber ? (
                            <span className="num block text-[11px] text-muted-foreground">
                              Broker #{load.brokerLoadNumber}
                            </span>
                          ) : null}
                          <span className="block text-[11px] text-muted-foreground">
                            {load.origin} → {load.destination}
                          </span>
                        </td>
                        <td className="num px-3 py-2">{load.delivery}</td>
                        <td className="num px-3 py-2 text-right">{money(gross)}</td>
                        <td className="num px-3 py-2 text-right">{money(base)}</td>
                        <td className="num px-3 py-2 text-right">{money(pay)}</td>
                        <td className="px-3 py-2">
                          <RowButton
                            onClick={() =>
                              update("loads", load.id, { settlementWeek: addDays(start, 7 * effWeeks) })
                            }
                          >
                            Bump to next
                          </RowButton>
                        </td>
                      </tr>
                    ))}
                    {totals.lines.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-5 text-center text-muted-foreground">
                          No loads land in this period.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </section>

              {nearby.length ? (
                <section className="panel px-3 py-3">
                  <h2 className="label">Nearby loads you can pull in</h2>
                  <ul className="mt-2 divide-y divide-border">
                    {nearby.map((l) => (
                      <li key={l.id} className="flex flex-wrap items-center gap-2 py-2 text-[13px]">
                        <span className="flex-1">
                          <span className="num font-semibold">{l.loadNumber || l.id}</span>{" "}
                          {l.origin} → {l.destination}
                          <span className="block text-[11px] text-muted-foreground">
                            Naturally falls in {periodLabel(naturalWeek(l))} · delivered {l.delivery}
                            {l.settlementWeek ? " · manually moved" : ""}
                          </span>
                        </span>
                        <span className="num text-[12px]">{money(loadGross(l))}</span>
                        <RowButton onClick={() => update("loads", l.id, { settlementWeek: start })}>
                          Pull into this period
                        </RowButton>
                        {l.settlementWeek ? (
                          <RowButton onClick={() => update("loads", l.id, { settlementWeek: "" })}>
                            Reset
                          </RowButton>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {totals.fuel.length ? (
                <section className="panel px-3 py-3">
                  <h2 className="label">Fuel in this period ({money(totals.fuelTotal)})</h2>
                  <ul className="mt-2 divide-y divide-border text-[12px]">
                    {totals.fuel.map((f) => (
                      <li key={f.id} className="flex items-center gap-3 py-1.5">
                        <span className="num">{f.date}</span>
                        <span className="flex-1">
                          {f.vendor || "Fuel stop"} {f.state ? `· ${f.state}` : ""}{" "}
                          {f.truckId ? `· ${f.truckId}` : ""}
                        </span>
                        <span className="num">{f.gallons ? `${f.gallons.toFixed(1)} gal` : ""}</span>
                        <span className="num">{money(f.amount)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>

            <div className="space-y-4">
              <section className="panel px-3 py-3">
                <h2 className="label">Deductions</h2>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {QUICK_DEDUCTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => addDeduction(q, 0)}
                      className="rounded-sm border border-input px-2 py-0.5 text-[12px] hover:bg-muted"
                    >
                      + {q}
                    </button>
                  ))}
                </div>

                <ul className="mt-3 space-y-1.5">
                  {totals.fuelTotal ? (
                    <li className="flex items-center gap-2 text-[13px] text-muted-foreground">
                      <span className="flex-1">Fuel — pay period (automatic)</span>
                      <span className="num">{money(totals.fuelTotal)}</span>
                    </li>
                  ) : null}
                  {deductions.map((d) => (
                    <li key={d.id} className="flex items-center gap-1.5">
                      <input
                        value={d.label}
                        onChange={(e) =>
                          setDeductions((rows) =>
                            rows.map((r) => (r.id === d.id ? { ...r, label: e.target.value } : r)),
                          )
                        }
                        placeholder="Label"
                        className={`${selectClass} flex-1`}
                      />
                      <input
                        type="number"
                        step="0.01"
                        value={d.amount || ""}
                        onChange={(e) =>
                          setDeductions((rows) =>
                            rows.map((r) =>
                              r.id === d.id ? { ...r, amount: Number(e.target.value) || 0 } : r,
                            ),
                          )
                        }
                        className={`${selectClass} num w-24`}
                      />
                      <RowButton onClick={() => setDeductions((rows) => rows.filter((r) => r.id !== d.id))}>
                        ✕
                      </RowButton>
                    </li>
                  ))}
                </ul>

                <div className="mt-3 flex gap-1.5 border-t border-border pt-3">
                  <input
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Custom deduction"
                    className={`${selectClass} flex-1`}
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className={`${selectClass} num w-24`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!label.trim()) return;
                      addDeduction(label.trim(), Number(amount) || 0);
                      setLabel("");
                      setAmount("");
                    }}
                    className="rounded-sm border border-input px-2 text-[12px] hover:bg-muted"
                  >
                    Add
                  </button>
                </div>
              </section>

              <section className="panel px-3 py-3 text-[13px]">
                <h2 className="label">Check summary</h2>
                <dl className="mt-2 space-y-1">
                  <Row label="Load gross" value={money(totals.gross)} />
                  <Row label="Pay base" value={money(totals.base)} />
                  <Row label={payMathLabel(driver)} value={money(totals.driverPay)} />
                  <Row label="Deductions" value={`(${money(totals.deductionTotal)})`} />
                </dl>
                <p className="mt-2 flex items-baseline justify-between border-t border-foreground/40 pt-2 font-semibold">
                  <span>Net check</span>
                  <span className="num">{money(totals.net)}</span>
                </p>
                <button
                  type="button"
                  onClick={saveSettlement}
                  disabled={totals.lines.length === 0}
                  className="mt-3 w-full rounded-sm bg-primary px-3 py-1.5 text-[13px] text-primary-foreground disabled:opacity-40"
                >
                  Save settlement
                </button>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Saving locks these loads and deductions to the period so you can print the sheet.
                </p>
              </section>
            </div>
          </div>
        ) : null}

        <section className="mt-8">
          <h2 className="label">Saved settlements</h2>
          <div className="panel mt-2 overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-border bg-subtle text-left">
                  <th className="px-3 py-2 font-medium">Settlement</th>
                  <th className="px-3 py-2 font-medium">Driver</th>
                  <th className="px-3 py-2 font-medium">Period</th>
                  <th className="px-3 py-2 text-right font-medium">Loads</th>
                  <th className="px-3 py-2 text-right font-medium">Net</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Sheet</th>
                  <th className="px-3 py-2 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {settlements.map((s) => {
                  const emp = employees.find((e) => e.id === s.employeeId);
                  const t = emp ? computeSettlement(s, emp, loads, expenses) : null;
                  return (
                    <tr key={s.id} className="border-b border-border last:border-0">
                      <td className="num px-3 py-2">{s.id}</td>
                      <td className="px-3 py-2">{s.driverName}</td>
                      <td className="px-3 py-2">{periodLabel(s.periodStart, s.weeks)}</td>
                      <td className="num px-3 py-2 text-right">{s.loadIds.length}</td>
                      <td className="num px-3 py-2 text-right">{t ? money(t.net) : "—"}</td>
                      <td className="px-3 py-2">
                        <select
                          value={s.status}
                          onChange={(e) =>
                            update("settlements", s.id, {
                              status: e.target.value as Settlement["status"],
                            })
                          }
                          className={`${selectClass} min-w-[6rem]`}
                        >
                          <option value="Open">Open</option>
                          <option value="Paid">Paid</option>
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <DownloadDocLink href={`/print/settlement-sheet/${s.id}`}>
                          Print / PDF
                        </DownloadDocLink>
                      </td>
                      <td className="px-3 py-2">
                        <RowButton onClick={() => remove("settlements", s.id)}>Delete</RowButton>
                      </td>
                    </tr>
                  );
                })}
                {settlements.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">
                      No settlements saved yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
        <p className="sr-only">Container width {Math.round(width)}px</p>
      </main>
      <SiteFooter />
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="num">{value}</dd>
    </div>
  );
}
