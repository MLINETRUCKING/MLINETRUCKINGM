import type { Settings as SettingsRow } from "@/generated/prisma/client";
import type { Tx } from "@/lib/db.server";
import { num } from "@/lib/num";
import {
  DEFAULT_SETTINGS,
  formatDocNumber,
  periodKey,
  type NumberReset,
  type TmsSettings,
} from "@/lib/tms/settings";

const RESET_TO_DB = { never: "NEVER", yearly: "YEARLY", monthly: "MONTHLY" } as const;
const RESET_FROM_DB = { NEVER: "never", YEARLY: "yearly", MONTHLY: "monthly" } as const;

export function settingsToUi(s: SettingsRow | null): TmsSettings {
  if (!s) return { ...DEFAULT_SETTINGS, company: { ...DEFAULT_SETTINGS.company } };
  return {
    company: {
      name: s.companyName,
      owner: s.companyOwner,
      address: s.companyAddress,
      phone: s.companyPhone,
      email: s.companyEmail,
      mc: s.companyMc,
      dot: s.companyDot,
      ein: s.companyEin,
    },
    currency: (s.currency as TmsSettings["currency"]) || "USD",
    taxLabel: s.taxLabel,
    taxRate: num(s.taxRate),
    defaultTerms: s.defaultTerms,
    fuelSurchargePerMile: num(s.fuelSurchargePerMile),
    invoicePrefix: s.invoicePrefix,
    invoiceNext: s.invoiceNext,
    receiptPrefix: s.receiptPrefix,
    receiptNext: s.receiptNext,
    pad: s.pad,
    numberReset: RESET_FROM_DB[s.numberReset] as NumberReset,
    sequencePeriod: s.sequencePeriod,
    onboarded: s.onboarded,
  };
}

function settingsToDb(s: TmsSettings) {
  return {
    companyName: s.company.name,
    companyOwner: s.company.owner,
    companyAddress: s.company.address,
    companyPhone: s.company.phone,
    companyEmail: s.company.email,
    companyMc: s.company.mc,
    companyDot: s.company.dot,
    companyEin: s.company.ein,
    currency: s.currency,
    taxLabel: s.taxLabel,
    taxRate: s.taxRate,
    defaultTerms: s.defaultTerms,
    fuelSurchargePerMile: s.fuelSurchargePerMile,
    invoicePrefix: s.invoicePrefix,
    invoiceNext: Math.max(1, Math.floor(s.invoiceNext)),
    receiptPrefix: s.receiptPrefix,
    receiptNext: Math.max(1, Math.floor(s.receiptNext)),
    pad: Math.max(0, Math.min(10, Math.floor(s.pad))),
    numberReset: RESET_TO_DB[s.numberReset],
    sequencePeriod: s.sequencePeriod,
    onboarded: s.onboarded,
  };
}

export async function saveSettings(tx: Tx, organizationId: string, s: TmsSettings) {
  const data = settingsToDb(s);
  await tx.settings.upsert({
    where: { organizationId },
    create: { organizationId, ...data },
    update: data,
  });
  if (s.company.name.trim()) {
    await tx.organization.update({ where: { id: organizationId }, data: { name: s.company.name.trim() } });
  }
}

/**
 * Consumes the next invoice/receipt number. Must run inside a transaction: the
 * settings row is locked (SELECT … FOR UPDATE) so two people can never get the same number.
 */
export async function issueDocNumber(tx: Tx, organizationId: string, kind: "invoice" | "receipt") {
  await tx.$executeRaw`SELECT 1 FROM tms.settings WHERE organization_id = ${organizationId}::uuid FOR UPDATE`;
  const row = await tx.settings.upsert({ where: { organizationId }, create: { organizationId }, update: {} });
  const s = settingsToUi(row);
  const period = periodKey(s.numberReset);
  const fresh = s.numberReset !== "never" && s.sequencePeriod !== period;
  const seq = fresh ? 1 : kind === "invoice" ? s.invoiceNext : s.receiptNext;
  const issued = formatDocNumber(kind === "invoice" ? s.invoicePrefix : s.receiptPrefix, seq, s.pad, period);
  await tx.settings.update({
    where: { organizationId },
    data: {
      sequencePeriod: period,
      invoiceNext: kind === "invoice" ? seq + 1 : fresh ? 1 : s.invoiceNext,
      receiptNext: kind === "receipt" ? seq + 1 : fresh ? 1 : s.receiptNext,
    },
  });
  return issued;
}
