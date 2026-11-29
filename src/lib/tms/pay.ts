import type {
  DeductionLine,
  DriverType,
  Employee,
  Expense,
  Load,
  Settlement,
} from "./data";

/* ————— week math: pay periods run Monday through Sunday ————— */

export const isoDay = (d: Date) => {
  const copy = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return copy.toISOString().slice(0, 10);
};

export const parseDay = (s: string) => new Date(`${s}T12:00:00`);

export function addDays(s: string, n: number) {
  const d = parseDay(s);
  d.setDate(d.getDate() + n);
  return isoDay(d);
}

/** Monday of the week containing this date. */
export function mondayOf(s: string) {
  if (!s) return "";
  const d = parseDay(s);
  const dow = (d.getDay() + 6) % 7; // 0 = Monday
  d.setDate(d.getDate() - dow);
  return isoDay(d);
}

export const currentMonday = () => mondayOf(isoDay(new Date()));

export const periodEndOf = (startMonday: string, weeks: number) =>
  addDays(startMonday, Math.max(1, weeks) * 7 - 1);

const pretty = (s: string) =>
  s ? parseDay(s).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—";

export function periodLabel(startMonday: string, weeks = 1) {
  if (!startMonday) return "Unscheduled";
  return `${pretty(startMonday)} – ${pretty(periodEndOf(startMonday, weeks))}`;
}

/* ————— load money ————— */

const round2 = (n: number) => Math.round(n * 100) / 100;

export const loadLinehaul = (l: Load) => l.rate || 0;
export const loadFsc = (l: Load) => l.fuelSurcharge || 0;
export const loadGross = (l: Load) => loadLinehaul(l) + loadFsc(l) + (l.accessorials || 0);

/** Week the load naturally settles in, from its delivery date. */
export const naturalWeek = (l: Load) => (l.delivery ? mondayOf(l.delivery) : "");
/** Week the load actually settles in, honouring a manual pull-in / bump. */
export const settlementWeek = (l: Load) => l.settlementWeek || naturalWeek(l);

/* ————— driver pay setup ————— */

export const driverTypeOf = (e: Employee): DriverType => e.driverType ?? "Company driver";

export function driverPercent(e: Employee) {
  if (typeof e.percent === "number" && e.percent > 0) return e.percent;
  if (e.payType === "Percentage") return round2((e.payRate || 0) * 100);
  return 0;
}

export const percentBasisOf = (e: Employee) => e.percentBasis ?? "gross";
export const payFrequencyOf = (e: Employee) => e.payFrequency ?? "Weekly";
export const weeksPerPeriod = (e: Employee) => (payFrequencyOf(e) === "Biweekly" ? 2 : 1);

/** Amount the percentage applies to: gross including fuel surcharge, or line haul only. */
export const payBase = (e: Employee, l: Load) =>
  percentBasisOf(e) === "linehaul" ? loadLinehaul(l) : loadLinehaul(l) + loadFsc(l);

/** Company drivers earn the percent; owner operators keep everything but the percent. */
export function loadDriverPay(e: Employee, l: Load) {
  const base = payBase(e, l);
  const pct = driverPercent(e) / 100;
  return round2(driverTypeOf(e) === "Owner operator" ? base * (1 - pct) : base * pct);
}

/** What the company keeps on this load before other costs. */
export const loadCompanyCut = (e: Employee, l: Load) =>
  round2(loadGross(l) - loadDriverPay(e, l));

export function payMathLabel(e: Employee) {
  const pct = driverPercent(e);
  const basis = percentBasisOf(e) === "linehaul" ? "line haul" : "gross";
  return driverTypeOf(e) === "Owner operator"
    ? `${basis} less ${pct}% company share`
    : `${pct}% of ${basis}`;
}


/* ————— period selection ————— */

export function loadsForPeriod(
  loads: Load[],
  driverName: string,
  startMonday: string,
  weeks: number,
) {
  const end = periodEndOf(startMonday, weeks);
  return loads.filter((l) => {
    if (l.driver !== driverName) return false;
    const w = settlementWeek(l);
    return !!w && w >= startMonday && w <= end;
  });
}

export function fuelForPeriod(
  expenses: Expense[],
  driverName: string,
  startMonday: string,
  weeks: number,
) {
  const end = periodEndOf(startMonday, weeks);
  return expenses.filter(
    (x) =>
      x.category === "Fuel" &&
      (x.driver ?? "") === driverName &&
      x.date >= startMonday &&
      x.date <= end,
  );
}

/* ————— settlement output ————— */

export interface SettlementLine {
  load: Load;
  gross: number;
  base: number;
  pay: number;
}

export interface SettlementTotals {
  lines: SettlementLine[];
  gross: number;
  base: number;
  driverPay: number;
  fuel: Expense[];
  fuelTotal: number;
  deductions: DeductionLine[];
  deductionTotal: number;
  net: number;
}

export function computeSettlement(
  settlement: Settlement,
  employee: Employee,
  allLoads: Load[],
  allExpenses: Expense[],
): SettlementTotals {
  const lines: SettlementLine[] = settlement.loadIds
    .map((id) => allLoads.find((l) => l.id === id))
    .filter((l): l is Load => !!l)
    .map((load) => ({
      load,
      gross: loadGross(load),
      base: payBase(employee, load),
      pay: loadDriverPay(employee, load),
    }));

  const fuel = fuelForPeriod(
    allExpenses,
    settlement.driverName,
    settlement.periodStart,
    settlement.weeks,
  );
  const fuelTotal = round2(fuel.reduce((s, x) => s + x.amount, 0));

  const manual = settlement.deductions ?? [];
  const deductions: DeductionLine[] = fuelTotal
    ? [
        {
          id: "auto-fuel",
          label: `Fuel — pay period (${fuel.length} transaction${fuel.length === 1 ? "" : "s"})`,
          amount: fuelTotal,
          auto: true,
        },
        ...manual,
      ]
    : manual;

  const gross = round2(lines.reduce((s, l) => s + l.gross, 0));
  const base = round2(lines.reduce((s, l) => s + l.base, 0));
  const driverPay = round2(lines.reduce((s, l) => s + l.pay, 0));
  const deductionTotal = round2(deductions.reduce((s, d) => s + d.amount, 0));

  return {
    lines,
    gross,
    base,
    driverPay,
    fuel,
    fuelTotal,
    deductions,
    deductionTotal,
    net: round2(driverPay - deductionTotal),
  };
}

export const QUICK_DEDUCTIONS = ["Fuel", "Insurance", "ELD", "IFTA", "Advance", "Trailer rent"];
