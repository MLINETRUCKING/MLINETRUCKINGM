const key = (v: unknown) => (v === null || v === undefined || v === "" ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(Number(v) || v));
/** True when any billing field differs between the saved row and the new values. */
export function billingChanged(prev: Record<string, unknown>, next: Record<string, unknown>) {
  return ["invoicedOn", "fundedOn", "paidOn", "amountPaid"].some((k) => key(prev[k]) !== key(next[k]));
}

/** Load status after a billing change. A load only stays paid while it has a paid date or amount,
 *  except imported PAID loads that never had either. */
export function paymentStatus(
  cur: string,
  prevHadPay: boolean,
  next: { invoicedOn: unknown; fundedOn: unknown; paidOn: unknown; amountPaid: unknown },
) {
  if (cur === "CANCELLED") return cur;
  if (next.paidOn || (next.amountPaid !== null && next.amountPaid !== undefined)) return "PAID";
  if (cur === "PAID" && !prevHadPay) return "PAID";
  if (cur === "PAID" || cur === "INVOICED" || cur === "DELIVERED")
    return next.invoicedOn || next.fundedOn ? "INVOICED" : "DELIVERED";
  return cur;
}

/** Billing state of one load, from its dates and what was paid. Shared by server and page. */
export const BILLING_STATES = [
  ["NOT_INVOICED", "Not invoiced"],
  ["AWAITING", "Awaiting payment"],
  ["OVERDUE", "Overdue (30+ days)"],
  ["FUNDED", "Funded"],
  ["FUNDED_OVERDUE", "Funded, broker overdue"],
  ["PAID", "Paid in full"],
  ["PAID_NO_AMOUNT", "Paid, amount not entered"],
  ["SHORT", "Short paid"],
  ["OVER", "Over paid"],
] as const;
export type BillingState = (typeof BILLING_STATES)[number][0];

export function billingState(
  l: { status: string; invoicedOn: string | null; fundedOn: string | null; paidOn: string | null; amountPaid: number | null; total: number },
  today: string,
): BillingState {
  if (l.amountPaid !== null) {
    if (l.amountPaid < l.total - 0.5) return "SHORT";
    if (l.amountPaid > l.total + 0.5) return "OVER";
    return "PAID";
  }
  if (l.paidOn || l.status === "PAID") return "PAID_NO_AMOUNT";
  const old = (d: string | null) => !!d && Date.parse(today) - Date.parse(d) > 30 * 86_400_000;
  if (l.fundedOn) return old(l.invoicedOn ?? l.fundedOn) ? "FUNDED_OVERDUE" : "FUNDED";
  if (!l.invoicedOn && l.status !== "INVOICED") return "NOT_INVOICED";
  if (l.invoicedOn && Date.parse(today) - Date.parse(l.invoicedOn) > 30 * 86_400_000) return "OVERDUE";
  return "AWAITING";
}
