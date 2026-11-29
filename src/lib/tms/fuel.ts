import type { Expense } from "./data";

export interface ParsedFuelRow {
  date: string;
  vendor: string;
  state: string;
  gallons: number;
  amount: number;
  truckId: string;
  raw: string;
  problem?: string;
}

const money = (v: string) => Number(String(v).replace(/[^0-9.-]/g, "")) || 0;

/** Accepts YYYY-MM-DD, MM/DD/YYYY, MM/DD/YY. */
function normalizeDate(v: string) {
  const s = v.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (!m) return "";
  const [, mm, dd, yy] = m;
  const year = yy.length === 2 ? `20${yy}` : yy;
  return `${year}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
}

function splitRow(line: string) {
  if (line.includes("\t")) return line.split("\t");
  if (line.includes(",")) return line.split(",");
  return line.split(/\s{2,}/);
}

/**
 * Parses rows pasted from a fuel card statement or CSV, client-side.
 * Expected column order: date, vendor, state, gallons, amount, truck (truck optional).
 */
export function parseFuelRows(text: string): ParsedFuelRow[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((l) => !/^date\b/i.test(l))
    .map((line) => {
      const cells = splitRow(line).map((c) => c.trim().replace(/^"|"$/g, ""));
      const [date = "", vendor = "", state = "", gallons = "", amount = "", truckId = ""] = cells;
      const row: ParsedFuelRow = {
        date: normalizeDate(date),
        vendor,
        state: state.toUpperCase().slice(0, 2),
        gallons: money(gallons),
        amount: money(amount),
        truckId,
        raw: line,
      };
      if (!row.date) row.problem = "Date not recognised";
      else if (!row.amount) row.problem = "Amount missing";
      return row;
    });
}

export function toExpenses(
  rows: ParsedFuelRow[],
  driver: string,
  fallbackTruck: string,
  nextId: (i: number) => string,
): Expense[] {
  return rows
    .filter((r) => !r.problem)
    .map((r, i) => ({
      id: nextId(i),
      date: r.date,
      category: "Fuel" as const,
      truckId: r.truckId || fallbackTruck,
      loadId: "",
      state: r.state || "OH",
      vendor: r.vendor,
      gallons: r.gallons,
      amount: r.amount,
      note: "Imported from fuel card statement",
      driver,
    }));
}

export const FUEL_SAMPLE = `2026-09-02, Pilot #442, OH, 118.4, 412.55, T-101
09/04/2026, Loves 318, IN, 96.2, 338.91, T-101`;
