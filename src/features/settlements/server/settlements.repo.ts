import type { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/lib/db.server";
import { fromDbDate, toDbDate, todayIso } from "@/lib/dates";
import { num } from "@/lib/num";
import type { Settlement } from "@/lib/tms/data";

import type { Lookups } from "../../workspace/server/lookups";

export const settlementInclude = {
  employee: { select: { ref: true } },
  loads: { orderBy: { position: "asc" }, select: { load: { select: { ref: true } } } },
  deductions: { orderBy: { position: "asc" } },
} satisfies Prisma.SettlementInclude;

type Row = Prisma.SettlementGetPayload<{ include: typeof settlementInclude }>;

export function settlementToUi(s: Row): Settlement {
  return {
    id: s.ref,
    employeeId: s.employee?.ref ?? "",
    driverName: s.driverName,
    periodStart: fromDbDate(s.periodStart),
    periodEnd: fromDbDate(s.periodEnd),
    weeks: s.weeks,
    loadIds: s.loads.map((l) => l.load.ref),
    deductions: s.deductions.map((d) => ({
      id: d.ref,
      label: d.label,
      amount: num(d.amount),
      ...(d.auto ? { auto: true } : {}),
    })),
    status: s.status === "PAID" ? "Paid" : "Open",
    createdAt: fromDbDate(s.createdOn),
    ...(s.note ? { note: s.note } : {}),
  };
}

/** A settlement, its loads and its deduction lines are written together, atomically (caller's transaction). */
export async function upsertSettlement(tx: Tx, organizationId: string, s: Settlement, lookups: Lookups) {
  const employeeId = (await lookups.employeeIdByRef(s.employeeId)) ?? (await lookups.employeeIdByName(s.driverName));
  const today = toDbDate(todayIso())!;
  const data = {
    employeeId,
    driverName: (s.driverName ?? "").trim(),
    periodStart: toDbDate(s.periodStart) ?? today,
    periodEnd: toDbDate(s.periodEnd) ?? today,
    weeks: Math.max(1, Math.round(Number(s.weeks) || 1)),
    status: s.status === "Paid" ? ("PAID" as const) : ("OPEN" as const),
    note: s.note ?? "",
    createdOn: toDbDate(s.createdAt) ?? today,
  };
  const row = await tx.settlement.upsert({
    where: { organizationId_ref: { organizationId, ref: s.id } },
    create: { organizationId, ref: s.id, ...data },
    update: data,
    select: { id: true },
  });

  const loadIds = [...new Set(await lookups.loadIdsByRefs(s.loadIds ?? []))];
  await tx.settlementLoad.deleteMany({ where: { settlementId: row.id } });
  if (loadIds.length) {
    await tx.settlementLoad.createMany({
      data: loadIds.map((loadId, position) => ({ settlementId: row.id, loadId, position })),
    });
  }

  await tx.settlementDeduction.deleteMany({ where: { settlementId: row.id } });
  if (s.deductions?.length) {
    await tx.settlementDeduction.createMany({
      data: s.deductions.map((d, position) => ({
        settlementId: row.id,
        ref: d.id || `D-${position + 1}`,
        label: d.label ?? "",
        amount: Number(d.amount) || 0,
        auto: !!d.auto,
        position,
      })),
      skipDuplicates: true,
    });
  }
}
