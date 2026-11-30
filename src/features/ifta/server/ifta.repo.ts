import type { IftaEntry as IftaRow } from "@/generated/prisma/client";
import type { Tx } from "@/lib/db.server";
import { num } from "@/lib/num";
import type { IftaEntry } from "@/lib/tms/data";

export function iftaToUi(i: IftaRow): IftaEntry {
  return { id: i.ref, quarter: i.quarter, state: i.state, miles: i.miles, taxPaidGallons: num(i.taxPaidGallons) };
}

export async function upsertIfta(tx: Tx, organizationId: string, i: IftaEntry) {
  const data = {
    quarter: i.quarter ?? "",
    state: (i.state ?? "").trim().toUpperCase(),
    miles: Math.round(Number(i.miles) || 0),
    taxPaidGallons: Number(i.taxPaidGallons) || 0,
  };
  await tx.iftaEntry.upsert({
    where: { organizationId_ref: { organizationId, ref: i.id } },
    create: { organizationId, ref: i.id, ...data },
    update: data,
  });
}
