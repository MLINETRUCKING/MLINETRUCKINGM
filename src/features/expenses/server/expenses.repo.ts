import type { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/lib/db.server";
import { fromDbDate, toDbDate, todayIso } from "@/lib/dates";
import { num } from "@/lib/num";
import type { Expense, ExpenseCategory } from "@/lib/tms/data";

import type { Lookups } from "../../workspace/server/lookups";

export const expenseInclude = {
  truck: { select: { ref: true } },
  load: { select: { ref: true } },
  driver: { select: { name: true } },
} satisfies Prisma.ExpenseInclude;

type Row = Prisma.ExpenseGetPayload<{ include: typeof expenseInclude }>;

const CATEGORY = {
  FUEL: "Fuel",
  TOLLS: "Tolls",
  REPAIRS: "Repairs",
  INSURANCE: "Insurance",
  PERMITS: "Permits",
  OTHER: "Other",
} as const;
const CATEGORY_DB = Object.fromEntries(Object.entries(CATEGORY).map(([k, v]) => [v, k])) as Record<
  ExpenseCategory,
  keyof typeof CATEGORY
>;

export function expenseToUi(e: Row): Expense {
  return {
    id: e.ref,
    date: fromDbDate(e.date),
    category: CATEGORY[e.category],
    truckId: e.truck?.ref ?? "",
    loadId: e.load?.ref ?? "",
    state: e.state,
    vendor: e.vendor,
    gallons: num(e.gallons),
    amount: num(e.amount),
    note: e.note,
    ...(e.driver ? { driver: e.driver.name } : {}),
  };
}

export async function upsertExpense(tx: Tx, organizationId: string, e: Expense, lookups: Lookups) {
  // Sequential on purpose: a transaction uses a single connection.
  const truckId = await lookups.truckIdByRef(e.truckId);
  const loadId = await lookups.loadIdByRef(e.loadId);
  const driverId = await lookups.employeeIdByName(e.driver);
  const data = {
    date: toDbDate(e.date) ?? toDbDate(todayIso())!,
    category: CATEGORY_DB[e.category] ?? "OTHER",
    truckId,
    loadId,
    driverId,
    state: (e.state ?? "").trim().toUpperCase(),
    vendor: (e.vendor ?? "").trim(),
    gallons: Number(e.gallons) || 0,
    amount: Number(e.amount) || 0,
    note: e.note ?? "",
  };
  await tx.expense.upsert({
    where: { organizationId_ref: { organizationId, ref: e.id } },
    create: { organizationId, ref: e.id, ...data },
    update: data,
  });
}
