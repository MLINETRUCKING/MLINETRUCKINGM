import { useState } from "react";
import { selectClass } from "@/components/tms/RecordForm";
import { FUEL_SAMPLE, parseFuelRows, toExpenses } from "@/lib/tms/fuel";
import { money } from "@/lib/tms/data";
import { useTms } from "@/lib/tms/store";

/** Paste rows from a fuel card statement or CSV; parsed in the browser. */
export function FuelImport() {
  const { state, add } = useTms();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [driver, setDriver] = useState("");
  const [truckId, setTruckId] = useState("");

  const rows = text.trim() ? parseFuelRows(text) : [];
  const good = rows.filter((r) => !r.problem);
  const total = good.reduce((s, r) => s + r.amount, 0);

  function importRows() {
    const base = Date.now();
    const expenses = toExpenses(good, driver, truckId, (i) => `X-${String(base + i).slice(-9)}`);
    for (const e of expenses) add("expenses", e);
    setText("");
    setOpen(false);
  }

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-sm border border-input px-3 py-1.5 text-[13px] hover:bg-muted"
      >
        Bulk add fuel
      </button>
    );

  return (
    <section className="panel bg-subtle px-4 py-4">
      <h2 className="label">Paste fuel card rows</h2>
      <p className="mt-1 text-[12px] text-muted-foreground">
        One transaction per line: date, vendor, state, gallons, amount, truck. Commas or tabs both
        work, so you can paste straight out of a statement or CSV.
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={6}
        placeholder={FUEL_SAMPLE}
        className={`${selectClass} mt-2 font-mono text-[12px]`}
      />

      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className="text-[12px]">
          <span className="label block">Tag to driver</span>
          <select
            value={driver}
            onChange={(e) => setDriver(e.target.value)}
            className={`${selectClass} mt-1 min-w-[10rem]`}
          >
            <option value="">Unassigned</option>
            {state.employees.map((e) => (
              <option key={e.id} value={e.name}>
                {e.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-[12px]">
          <span className="label block">Default truck</span>
          <select
            value={truckId}
            onChange={(e) => setTruckId(e.target.value)}
            className={`${selectClass} mt-1 min-w-[8rem]`}
          >
            <option value="">—</option>
            {state.trucks.map((t) => (
              <option key={t.id} value={t.id}>
                Unit {t.unit}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={importRows}
          disabled={good.length === 0}
          className="rounded-sm bg-primary px-3 py-1.5 text-[13px] text-primary-foreground disabled:opacity-40"
        >
          Import {good.length || ""} transaction{good.length === 1 ? "" : "s"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-sm border border-input px-3 py-1.5 text-[13px] hover:bg-muted"
        >
          Cancel
        </button>
      </div>

      {rows.length ? (
        <div className="mt-3 overflow-x-auto">
          <p className="text-[12px] text-muted-foreground">
            {good.length} of {rows.length} rows readable · {money(total)} total
          </p>
          <table className="mt-1 w-full text-[12px]">
            <thead>
              <tr className="border-b border-border text-left">
                <th className="px-2 py-1 font-medium">Date</th>
                <th className="px-2 py-1 font-medium">Vendor</th>
                <th className="px-2 py-1 font-medium">State</th>
                <th className="px-2 py-1 text-right font-medium">Gallons</th>
                <th className="px-2 py-1 text-right font-medium">Amount</th>
                <th className="px-2 py-1 font-medium">Truck</th>
                <th className="px-2 py-1 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b border-border last:border-0">
                  <td className="num px-2 py-1">{r.date || "—"}</td>
                  <td className="px-2 py-1">{r.vendor}</td>
                  <td className="num px-2 py-1">{r.state}</td>
                  <td className="num px-2 py-1 text-right">{r.gallons || "—"}</td>
                  <td className="num px-2 py-1 text-right">{money(r.amount)}</td>
                  <td className="num px-2 py-1">{r.truckId || truckId || "—"}</td>
                  <td className="px-2 py-1 text-destructive">{r.problem ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
