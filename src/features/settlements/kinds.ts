/** Deduction / addition types, taken from the pay workbooks. */
export const LINE_KINDS = [
  ["FUEL", "Fuel (EFS)"],
  ["INSURANCE", "Insurance"],
  ["ELD", "ELD"],
  ["MONTHLY", "Monthly expense"],
  ["IFTA", "IFTA / state taxes"],
  ["ADVANCE", "Cash advance"],
  ["ESCROW", "Escrow"],
  ["OOIDA", "OOIDA"],
  ["FEE", "Fee"],
  ["OTHER", "Other deduction"],
  ["BONUS", "Bonus (added)"],
  ["REIMBURSEMENT", "Reimbursement (added)"],
] as const;

export const ADDS = new Set(["BONUS", "REIMBURSEMENT"]);

export function kindLabel(k: string) {
  return LINE_KINDS.find((x) => x[0] === k)?.[1] ?? k;
}
