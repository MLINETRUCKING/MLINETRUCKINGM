import type { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/lib/db.server";
import { fromDbDate, toDbDate } from "@/lib/dates";
import { num, optNum } from "@/lib/num";
import type { Employee } from "@/lib/tms/data";

export const employeeInclude = {
  fixedDeductions: { orderBy: { position: "asc" } },
} satisfies Prisma.EmployeeInclude;

type Row = Prisma.EmployeeGetPayload<{ include: typeof employeeInclude }>;

const PAY_TYPE = { PER_MILE: "Per mile", PERCENTAGE: "Percentage", HOURLY: "Hourly" } as const;
const PAY_TYPE_DB = { "Per mile": "PER_MILE", Percentage: "PERCENTAGE", Hourly: "HOURLY" } as const;
const DRIVER_TYPE = { OWNER_OPERATOR: "Owner operator", COMPANY_DRIVER: "Company driver" } as const;
const DRIVER_TYPE_DB = { "Owner operator": "OWNER_OPERATOR", "Company driver": "COMPANY_DRIVER" } as const;
const FREQ = { WEEKLY: "Weekly", BIWEEKLY: "Biweekly" } as const;
const FREQ_DB = { Weekly: "WEEKLY", Biweekly: "BIWEEKLY" } as const;

export function employeeToUi(e: Row): Employee {
  return {
    id: e.ref,
    name: e.name,
    role: e.role,
    cdl: e.cdl,
    phone: e.phone,
    payType: PAY_TYPE[e.payType],
    payRate: num(e.payRate),
    hiredOn: fromDbDate(e.hiredOn),
    status: e.status === "ON_LEAVE" ? "On leave" : "Active",
    driverType: e.driverType ? DRIVER_TYPE[e.driverType] : undefined,
    percent: optNum(e.percent),
    percentBasis: e.percentBasis ? (e.percentBasis === "GROSS" ? "gross" : "linehaul") : undefined,
    payFrequency: e.payFrequency ? FREQ[e.payFrequency] : undefined,
    fixedDeductions: e.fixedDeductions.map((d) => ({ id: d.ref, label: d.label, amount: num(d.amount) })),
  };
}

export async function upsertEmployee(tx: Tx, organizationId: string, e: Employee) {
  const data = {
    name: e.name.trim(),
    role: e.role || "Company Driver",
    cdl: e.cdl ?? "",
    phone: e.phone ?? "",
    payType: PAY_TYPE_DB[e.payType] ?? "PER_MILE",
    payRate: e.payRate || 0,
    hiredOn: toDbDate(e.hiredOn),
    status: e.status === "On leave" ? ("ON_LEAVE" as const) : ("ACTIVE" as const),
    driverType: e.driverType ? DRIVER_TYPE_DB[e.driverType] : null,
    percent: e.percent ?? null,
    percentBasis: e.percentBasis ? (e.percentBasis === "gross" ? ("GROSS" as const) : ("LINEHAUL" as const)) : null,
    payFrequency: e.payFrequency ? FREQ_DB[e.payFrequency] : null,
  };
  const row = await tx.employee.upsert({
    where: { organizationId_ref: { organizationId, ref: e.id } },
    create: { organizationId, ref: e.id, ...data },
    update: data,
    select: { id: true },
  });
  await tx.fixedDeduction.deleteMany({ where: { employeeId: row.id } });
  if (e.fixedDeductions?.length) {
    await tx.fixedDeduction.createMany({
      data: e.fixedDeductions.map((d, i) => ({
        employeeId: row.id,
        ref: d.id || `D-${i + 1}`,
        label: d.label ?? "",
        amount: d.amount || 0,
        position: i,
      })),
      skipDuplicates: true,
    });
  }
  return row.id;
}
