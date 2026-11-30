import { db, type Tx } from "@/lib/db.server";
import type { TmsState } from "@/lib/tms/store";
import type { TmsSettings } from "@/lib/tms/settings";

import { ForbiddenError, type Access } from "../../auth/server/membership";
import { clientToUi, upsertClient } from "../../clients/server/clients.repo";
import { employeeInclude, employeeToUi, upsertEmployee } from "../../drivers/server/employees.repo";
import { expenseInclude, expenseToUi, upsertExpense } from "../../expenses/server/expenses.repo";
import { maintenanceInclude, maintenanceToUi, truckToUi, upsertMaintenance, upsertTruck } from "../../fleet/server/fleet.repo";
import { iftaToUi, upsertIfta } from "../../ifta/server/ifta.repo";
import { DRIVER_EDITABLE_LOAD_FIELDS, loadInclude, loadToUi, upsertLoad } from "../../loads/server/loads.repo";
import { issueDocNumber, saveSettings, settingsToUi } from "../../settings/server/settings.repo";
import { settlementInclude, settlementToUi, upsertSettlement } from "../../settlements/server/settlements.repo";
import { KIND_SCHEMAS, type Kind } from "../schemas";
import { Lookups } from "./lookups";

/** What the browser learns about the signed-in user. */
export interface MemberInfo {
  userId: string;
  ownerId: string;
  role: "owner" | "driver";
  employeeId: string | null;
  employeeName: string | null;
  email: string | null;
}

export function memberInfo(a: Access): MemberInfo {
  return {
    userId: a.userId,
    ownerId: a.organizationId,
    role: a.role,
    employeeId: a.employeeRef,
    employeeName: a.employeeName,
    email: a.email,
  };
}

/**
 * Everything the console shows for this business, loaded with one query per table,
 * all in parallel (no per-row queries). Drivers only receive their own loads, the
 * trucks and the business settings.
 */
export async function loadWorkspace(access: Access): Promise<TmsState> {
  const prisma = db();
  const organizationId = access.organizationId;
  const isOwner = access.role === "owner";
  const loadWhere = isOwner
    ? { organizationId }
    : { organizationId, driverId: access.employeeId ?? "00000000-0000-0000-0000-000000000000" };

  const [settings, loads, trucks, clients, employees, settlements, expenses, maintenance, ifta] = await Promise.all([
    prisma.settings.findUnique({ where: { organizationId } }),
    prisma.load.findMany({ where: loadWhere, include: loadInclude, orderBy: { createdAt: "desc" } }),
    prisma.truck.findMany({ where: { organizationId }, orderBy: { ref: "asc" } }),
    isOwner ? prisma.client.findMany({ where: { organizationId }, orderBy: { name: "asc" } }) : [],
    isOwner
      ? prisma.employee.findMany({ where: { organizationId }, include: employeeInclude, orderBy: { ref: "asc" } })
      : // Drivers only get their own record, without pay details, so their loads show their name.
        prisma.employee.findMany({
          where: { organizationId, id: access.employeeId ?? "00000000-0000-0000-0000-000000000000" },
          include: employeeInclude,
        }),
    isOwner
      ? prisma.settlement.findMany({ where: { organizationId }, include: settlementInclude, orderBy: { createdAt: "desc" } })
      : [],
    isOwner
      ? prisma.expense.findMany({ where: { organizationId }, include: expenseInclude, orderBy: { date: "desc" } })
      : [],
    isOwner
      ? prisma.maintenanceRecord.findMany({ where: { organizationId }, include: maintenanceInclude, orderBy: { date: "desc" } })
      : [],
    isOwner ? prisma.iftaEntry.findMany({ where: { organizationId }, orderBy: { quarter: "desc" } }) : [],
  ]);

  return {
    settings: settingsToUi(settings),
    loads: loads.map(loadToUi),
    trucks: trucks.map(truckToUi),
    clients: clients.map(clientToUi),
    employees: employees.map(employeeToUi).map((e) =>
      isOwner
        ? e
        : { ...e, cdl: "", payRate: 0, percent: undefined, percentBasis: undefined, fixedDeductions: [] },
    ),
    settlements: settlements.map(settlementToUi),
    expenses: expenses.map(expenseToUi),
    maintenance: maintenance.map(maintenanceToUi),
    ifta: ifta.map(iftaToUi),
  };
}

type AnyRow = TmsState[Kind][number];

async function writeRow(tx: Tx, organizationId: string, kind: Kind, row: AnyRow, lookups: Lookups) {
  switch (kind) {
    case "loads":
      await upsertLoad(tx, organizationId, row as TmsState["loads"][number], lookups);
      break;
    case "clients":
      await upsertClient(tx, organizationId, row as TmsState["clients"][number]);
      break;
    case "employees":
      await upsertEmployee(tx, organizationId, row as TmsState["employees"][number]);
      lookups.invalidate();
      break;
    case "trucks":
      await upsertTruck(tx, organizationId, row as TmsState["trucks"][number]);
      lookups.invalidate();
      break;
    case "expenses":
      await upsertExpense(tx, organizationId, row as TmsState["expenses"][number], lookups);
      break;
    case "maintenance":
      await upsertMaintenance(tx, organizationId, row as TmsState["maintenance"][number], lookups);
      break;
    case "ifta":
      await upsertIfta(tx, organizationId, row as TmsState["ifta"][number]);
      break;
    case "settlements":
      await upsertSettlement(tx, organizationId, row as TmsState["settlements"][number], lookups);
      break;
  }
}

/** A driver may only touch their own loads, and only operational fields. */
async function driverMergedLoad(tx: Tx, access: Access, incoming: TmsState["loads"][number]) {
  if (!access.employeeId) throw new ForbiddenError("Your login isn't linked to a driver.");
  const existing = await tx.load.findFirst({
    where: { organizationId: access.organizationId, ref: incoming.id, driverId: access.employeeId },
    include: loadInclude,
  });
  if (!existing) throw new ForbiddenError("You can only update loads assigned to you.");
  const merged = { ...loadToUi(existing) };
  const patch: Partial<TmsState["loads"][number]> = {};
  for (const field of DRIVER_EDITABLE_LOAD_FIELDS) {
    if (field in incoming) Object.assign(patch, { [field]: incoming[field] });
  }
  return { ...merged, ...patch };
}

export async function saveRecord(access: Access, kind: Kind, input: unknown) {
  const row = KIND_SCHEMAS[kind].parse(input) as AnyRow;
  if (access.role !== "owner" && kind !== "loads") throw new ForbiddenError();
  await db().$transaction(async (tx) => {
    const value = access.role === "owner" ? row : await driverMergedLoad(tx, access, row as TmsState["loads"][number]);
    await writeRow(tx, access.organizationId, kind, value, new Lookups(tx, access.organizationId));
  });
}

/** Deletes one record. Drivers, trucks and clients still used by loads can't be deleted (history would break). */
export async function deleteRecord(access: Access, kind: Kind, ref: string) {
  if (access.role !== "owner") throw new ForbiddenError();
  const organizationId = access.organizationId;
  const where = { organizationId_ref: { organizationId, ref } };
  const prisma = db();
  await prisma.$transaction(async (tx) => {
    switch (kind) {
      case "employees": {
        const e = await tx.employee.findUnique({ where, select: { id: true, _count: { select: { loads: true } } } });
        if (!e) return;
        if (e._count.loads) throw new Error("This driver has loads on record. Set them to “On leave” instead of deleting.");
        await tx.employee.delete({ where });
        return;
      }
      case "trucks": {
        const t = await tx.truck.findUnique({ where, select: { id: true, _count: { select: { loads: true } } } });
        if (!t) return;
        if (t._count.loads) throw new Error("This truck has loads on record. Set it to “Out of service” instead of deleting.");
        await tx.truck.delete({ where });
        return;
      }
      case "clients": {
        const c = await tx.client.findUnique({ where, select: { id: true, _count: { select: { loads: true } } } });
        if (!c) return;
        if (c._count.loads) throw new Error("This client has loads on record and can't be deleted.");
        await tx.client.delete({ where });
        return;
      }
      case "loads":
        await tx.load.deleteMany({ where: { organizationId, ref } });
        return;
      case "expenses":
        await tx.expense.deleteMany({ where: { organizationId, ref } });
        return;
      case "maintenance":
        await tx.maintenanceRecord.deleteMany({ where: { organizationId, ref } });
        return;
      case "ifta":
        await tx.iftaEntry.deleteMany({ where: { organizationId, ref } });
        return;
      case "settlements":
        await tx.settlement.deleteMany({ where: { organizationId, ref } });
        return;
    }
  });
}

/**
 * Replaces every record of one kind (backup restore / CSV import) in a single
 * transaction: either the whole import lands or nothing changes.
 */
export async function replaceRecords(access: Access, kind: Kind, input: unknown[]) {
  if (access.role !== "owner") throw new ForbiddenError();
  const schema = KIND_SCHEMAS[kind];
  const rows = input.map((r) => schema.parse(r) as AnyRow);
  const organizationId = access.organizationId;
  const refs = rows.map((r) => r.id);
  await db().$transaction(
    async (tx) => {
      const keep = { organizationId, ref: { notIn: refs } };
      switch (kind) {
        case "loads": await tx.load.deleteMany({ where: keep }); break;
        case "clients": await tx.client.deleteMany({ where: keep }); break;
        case "employees": await tx.employee.deleteMany({ where: keep }); break;
        case "trucks": await tx.truck.deleteMany({ where: keep }); break;
        case "expenses": await tx.expense.deleteMany({ where: keep }); break;
        case "maintenance": await tx.maintenanceRecord.deleteMany({ where: keep }); break;
        case "ifta": await tx.iftaEntry.deleteMany({ where: keep }); break;
        case "settlements": await tx.settlement.deleteMany({ where: keep }); break;
      }
      const lookups = new Lookups(tx, organizationId);
      for (const row of rows) await writeRow(tx, organizationId, kind, row, lookups);
    },
    { timeout: 60_000, maxWait: 10_000 },
  );
}

export async function updateSettings(access: Access, input: unknown) {
  if (access.role !== "owner") throw new ForbiddenError();
  const { settingsSchema } = await import("../schemas");
  const s = settingsSchema.parse(input) as TmsSettings;
  await db().$transaction((tx) => saveSettings(tx, access.organizationId, s));
}

/**
 * Gives a load its invoice or receipt number — exactly once. The number is consumed and
 * written onto the load in the same transaction, so concurrent clicks can't double-issue.
 */
export async function assignDocumentNumber(access: Access, loadRef: string, kind: "invoice" | "receipt") {
  if (access.role !== "owner") throw new ForbiddenError();
  const organizationId = access.organizationId;
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM tms.loads WHERE organization_id = ${organizationId}::uuid AND ref = ${loadRef} FOR UPDATE`;
    const load = await tx.load.findUnique({
      where: { organizationId_ref: { organizationId, ref: loadRef } },
      select: { invoiceNumber: true, receiptNumber: true },
    });
    if (!load) throw new Error("That load no longer exists.");
    const existing = kind === "invoice" ? load.invoiceNumber : load.receiptNumber;
    if (existing) return existing;
    const issued = await issueDocNumber(tx, organizationId, kind);
    await tx.load.update({
      where: { organizationId_ref: { organizationId, ref: loadRef } },
      data: kind === "invoice" ? { invoiceNumber: issued } : { receiptNumber: issued },
    });
    return issued;
  });
}

/** Erases all business records (keeps logins and the business itself). */
export async function resetWorkspace(access: Access) {
  if (access.role !== "owner") throw new ForbiddenError();
  const organizationId = access.organizationId;
  await db().$transaction(async (tx) => {
    await tx.settlement.deleteMany({ where: { organizationId } });
    await tx.expense.deleteMany({ where: { organizationId } });
    await tx.maintenanceRecord.deleteMany({ where: { organizationId } });
    await tx.iftaEntry.deleteMany({ where: { organizationId } });
    await tx.load.deleteMany({ where: { organizationId } });
    await tx.member.updateMany({ where: { organizationId }, data: { employeeId: null } });
    await tx.employee.deleteMany({ where: { organizationId } });
    await tx.truck.deleteMany({ where: { organizationId } });
    await tx.client.deleteMany({ where: { organizationId } });
    await tx.settings.deleteMany({ where: { organizationId } });
    await tx.settings.create({ data: { organizationId } });
  });
}
