import { BUSINESS } from "./data";

export interface CompanyInfo {
  name: string;
  owner: string;
  address: string;
  phone: string;
  email: string;
  mc: string;
  dot: string;
  ein: string;
}

export type NumberReset = "never" | "yearly" | "monthly";

export interface TmsSettings {
  company: CompanyInfo;
  currency: "USD" | "CAD" | "MXN" | "EUR";
  taxLabel: string;
  /** Percent, e.g. 7.5 */
  taxRate: number;
  defaultTerms: string;
  fuelSurchargePerMile: number;
  invoicePrefix: string;
  invoiceNext: number;
  receiptPrefix: string;
  receiptNext: number;
  pad: number;
  numberReset: NumberReset;
  /** Period the current sequence belongs to, e.g. "2026" or "2026-08". */
  sequencePeriod: string;
  onboarded: boolean;
}

export const CURRENCIES = ["USD", "CAD", "MXN", "EUR"] as const;
export const TERMS_OPTIONS = ["Due on receipt", "Net 15", "Net 30", "Net 45", "Net 60"] as const;
export const RESET_OPTIONS: { value: NumberReset; label: string }[] = [
  { value: "never", label: "Never — one continuous sequence" },
  { value: "yearly", label: "Reset every January 1" },
  { value: "monthly", label: "Reset on the 1st of each month" },
];

export const DEFAULT_SETTINGS: TmsSettings = {
  company: {
    name: BUSINESS.name,
    owner: BUSINESS.owner,
    address: BUSINESS.address,
    phone: BUSINESS.phone,
    email: BUSINESS.email,
    mc: BUSINESS.mc,
    dot: BUSINESS.dot,
    ein: BUSINESS.ein,
  },
  currency: "USD",
  taxLabel: "Sales tax",
  taxRate: 0,
  defaultTerms: "Net 30",
  fuelSurchargePerMile: 0,
  invoicePrefix: "INV-",
  invoiceNext: 1001,
  receiptPrefix: "RCT-",
  receiptNext: 1001,
  pad: 4,
  numberReset: "never",
  sequencePeriod: "",
  onboarded: false,
};

export function periodKey(reset: NumberReset, date = new Date()) {
  if (reset === "yearly") return String(date.getFullYear());
  if (reset === "monthly") return date.toISOString().slice(0, 7);
  return "all";
}

export function formatDocNumber(prefix: string, seq: number, pad: number, period: string) {
  const body = String(Math.max(1, Math.floor(seq))).padStart(Math.max(0, pad), "0");
  const scope = period && period !== "all" ? `${period.replace("-", "")}-` : "";
  return `${prefix}${scope}${body}`;
}

/** Preview of the next number without consuming it. */
export function previewNumber(s: TmsSettings, kind: "invoice" | "receipt") {
  const period = periodKey(s.numberReset);
  const fresh = s.sequencePeriod !== period && s.numberReset !== "never";
  const seq = fresh ? 1 : kind === "invoice" ? s.invoiceNext : s.receiptNext;
  return formatDocNumber(
    kind === "invoice" ? s.invoicePrefix : s.receiptPrefix,
    seq,
    s.pad,
    period,
  );
}

export function currencySymbol(c: TmsSettings["currency"]) {
  return c === "EUR" ? "€" : "$";
}
