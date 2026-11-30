import type { MaintenanceRecord as MaintenanceRow, Prisma, Truck as TruckRow } from "@/generated/prisma/client";
import type { Tx } from "@/lib/db.server";
import { fromDbDate, toDbDate, todayIso } from "@/lib/dates";
import { num } from "@/lib/num";
import type { MaintenanceRecord, Truck } from "@/lib/tms/data";

import type { Lookups } from "../../workspace/server/lookups";

const STATUS = { ACTIVE: "Active", IN_SHOP: "In shop", OUT_OF_SERVICE: "Out of service" } as const;
const STATUS_DB = { Active: "ACTIVE", "In shop": "IN_SHOP", "Out of service": "OUT_OF_SERVICE" } as const;

export function truckToUi(t: TruckRow): Truck {
  return {
    id: t.ref,
    unit: t.unit,
    year: t.year ?? 0,
    make: t.make,
    model: t.model,
    vin: t.vin,
    plate: t.plate,
    odometer: t.odometer,
    lastServiceMiles: t.lastServiceMiles,
    serviceIntervalMiles: t.serviceIntervalMiles,
    status: STATUS[t.status],
  };
}

const int = (v: unknown) => Math.round(Number(v) || 0);

export async function upsertTruck(tx: Tx, organizationId: string, t: Truck) {
  const data = {
    unit: t.unit || t.id,
    year: t.year ? int(t.year) : null,
    make: t.make ?? "",
    model: t.model ?? "",
    vin: t.vin ?? "",
    plate: t.plate ?? "",
    odometer: int(t.odometer),
    lastServiceMiles: int(t.lastServiceMiles),
    serviceIntervalMiles: int(t.serviceIntervalMiles) || 25000,
    status: STATUS_DB[t.status] ?? "ACTIVE",
  } satisfies Prisma.TruckUncheckedUpdateInput;
  await tx.truck.upsert({
    where: { organizationId_ref: { organizationId, ref: t.id } },
    create: { organizationId, ref: t.id, ...data },
    update: data,
  });
}

export const maintenanceInclude = { truck: { select: { ref: true } } } satisfies Prisma.MaintenanceRecordInclude;

export function maintenanceToUi(m: MaintenanceRow & { truck: { ref: string } }): MaintenanceRecord {
  return {
    id: m.ref,
    truckId: m.truck.ref,
    date: fromDbDate(m.date),
    odometer: m.odometer,
    type: m.type,
    vendor: m.vendor,
    cost: num(m.cost),
    note: m.note,
  };
}

export async function upsertMaintenance(tx: Tx, organizationId: string, m: MaintenanceRecord, lookups: Lookups) {
  const truckId = await lookups.truckIdByRef(m.truckId);
  if (!truckId) throw new Error(`Pick a truck for maintenance record ${m.id}.`);
  const data = {
    truckId,
    date: toDbDate(m.date) ?? toDbDate(todayIso())!,
    odometer: int(m.odometer),
    type: m.type || "Service",
    vendor: m.vendor ?? "",
    cost: m.cost || 0,
    note: m.note ?? "",
  };
  await tx.maintenanceRecord.upsert({
    where: { organizationId_ref: { organizationId, ref: m.id } },
    create: { organizationId, ref: m.id, ...data },
    update: data,
  });
}
