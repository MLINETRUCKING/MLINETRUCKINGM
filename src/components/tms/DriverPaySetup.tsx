import { selectClass } from "@/components/tms/RecordForm";
import { money, type Employee, type FixedDeduction } from "@/lib/tms/data";
import { driverPercent, driverTypeOf, payMathLabel, percentBasisOf } from "@/lib/tms/pay";
import { useTms } from "@/lib/tms/store";

const uid = () => Math.random().toString(36).slice(2, 9);

/** Driver type, percentage, basis, pay frequency and recurring deductions. */
export function DriverPaySetup({ employee }: { employee: Employee }) {
  const { update } = useTms();
  const fixed = employee.fixedDeductions ?? [];

  const setFixed = (rows: FixedDeduction[]) =>
    update("employees", employee.id, { fixedDeductions: rows });

  return (
    <div className="bg-subtle px-3 py-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block text-[12px]">
          <span className="label block">Driver type</span>
          <select
            value={driverTypeOf(employee)}
            onChange={(e) =>
              update("employees", employee.id, {
                driverType: e.target.value as Employee["driverType"],
              })
            }
            className={`${selectClass} mt-1`}
          >
            <option value="Company driver">Company driver</option>
            <option value="Owner operator">Owner operator</option>
          </select>
        </label>

        <label className="block text-[12px]">
          <span className="label block">
            {driverTypeOf(employee) === "Owner operator"
              ? "Your cut (%) — usually 10–12"
              : "Driver share (%) — usually 20–30"}
          </span>
          <input
            type="number"
            step="0.5"
            value={employee.percent ?? driverPercent(employee) ?? ""}
            onChange={(e) =>
              update("employees", employee.id, { percent: Number(e.target.value) || 0 })
            }
            className={`${selectClass} num mt-1`}
          />
        </label>

        <label className="block text-[12px]">
          <span className="label block">Percentage calculates on</span>
          <select
            value={percentBasisOf(employee)}
            onChange={(e) =>
              update("employees", employee.id, {
                percentBasis: e.target.value as Employee["percentBasis"],
              })
            }
            className={`${selectClass} mt-1`}
          >
            <option value="gross">Gross incl. fuel surcharge</option>
            <option value="linehaul">Line haul only</option>
          </select>
        </label>

        <label className="block text-[12px]">
          <span className="label block">Pay frequency</span>
          <select
            value={employee.payFrequency ?? "Weekly"}
            onChange={(e) =>
              update("employees", employee.id, {
                payFrequency: e.target.value as Employee["payFrequency"],
              })
            }
            className={`${selectClass} mt-1`}
          >
            <option value="Weekly">Weekly</option>
            <option value="Biweekly">Biweekly (two closed weeks)</option>
          </select>
        </label>
      </div>

      <p className="mt-2 text-[12px] text-muted-foreground">
        Settlements pay {payMathLabel(employee)}.
      </p>

      <div className="mt-3 border-t border-border pt-3">
        <span className="label">Recurring deductions (pre-fill every settlement)</span>
        <ul className="mt-2 space-y-1.5">
          {fixed.map((d) => (
            <li key={d.id} className="flex items-center gap-1.5">
              <input
                value={d.label}
                onChange={(e) =>
                  setFixed(fixed.map((r) => (r.id === d.id ? { ...r, label: e.target.value } : r)))
                }
                placeholder="ELD, insurance…"
                className={`${selectClass} max-w-[16rem] flex-1`}
              />
              <input
                type="number"
                step="0.01"
                value={d.amount || ""}
                onChange={(e) =>
                  setFixed(
                    fixed.map((r) =>
                      r.id === d.id ? { ...r, amount: Number(e.target.value) || 0 } : r,
                    ),
                  )
                }
                className={`${selectClass} num w-24`}
              />
              <button
                type="button"
                onClick={() => setFixed(fixed.filter((r) => r.id !== d.id))}
                className="rounded-sm border border-input px-2 py-0.5 text-[12px] hover:bg-muted"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {["ELD", "Insurance", "Trailer rent", "Escrow"].map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setFixed([...fixed, { id: uid(), label: q, amount: 0 }])}
              className="rounded-sm border border-input px-2 py-0.5 text-[12px] hover:bg-muted"
            >
              + {q}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setFixed([...fixed, { id: uid(), label: "", amount: 0 }])}
            className="rounded-sm border border-input px-2 py-0.5 text-[12px] hover:bg-muted"
          >
            + Custom
          </button>
        </div>
        {fixed.length ? (
          <p className="num mt-2 text-[12px] text-muted-foreground">
            {money(fixed.reduce((s, d) => s + d.amount, 0))} pre-filled each period.
          </p>
        ) : null}
      </div>
    </div>
  );
}
