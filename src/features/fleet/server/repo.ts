import { db } from "@/lib/db.server";

import { FIELDS, type Entity } from "../fields";

type Row = Record<string, unknown>;

/** Form values -> Prisma data (dates, booleans, decimals). */
function toDb(entity: Entity, data: Row) {
  const out: Row = {};
  for (const f of FIELDS[entity]) {
    const v = data[f.name];
    if (f.kind === "date") out[f.name] = v ? new Date(`${v}T00:00:00Z`) : null;
    else if (entity === "driver" && f.name === "active") out[f.name] = v !== "false";
    else if (f.kind === "number" && (f.name === "year" || f.name === "payTriggerDays")) out[f.name] = v == null ? null : Math.round(v as number);
    else out[f.name] = v ?? null;
  }
  // enums and required numbers must not be null: let the column default apply instead
  for (const [k, v] of Object.entries(out)) if (v === null && FIELDS[entity].find((f) => f.name === k)?.kind === "select") delete out[k];
  return out;
}

/** Prisma row -> plain JSON for the browser. */
export type Json = string | number | null;
function toJson(entity: Entity, row: Row): Record<string, Json> {
  const out: Record<string, Json> = { id: row.id as string };
  for (const f of FIELDS[entity]) {
    const v = row[f.name];
    if (v instanceof Date) out[f.name] = v.toISOString().slice(0, 10);
    else if (v != null && typeof v === "object" && "toNumber" in v) out[f.name] = (v as { toNumber(): number }).toNumber();
    else if (typeof v === "boolean") out[f.name] = String(v);
    else out[f.name] = (v as Json) ?? null;
  }
  if (entity === "driver") out.truckUnit = (row.truck as { unit?: string } | null)?.unit ?? null;
  return out;
}

const delegate = (entity: Entity) =>
  ({ driver: db().driver, truck: db().truck, trailer: db().trailer })[entity] as unknown as {
    findMany(a: object): Promise<Row[]>;
    create(a: object): Promise<Row>;
    update(a: object): Promise<Row>;
  };

export async function list(entity: Entity) {
  const rows = await delegate(entity).findMany({
    orderBy: entity === "driver" ? { name: "asc" } : { unit: "asc" },
    ...(entity === "driver" ? { include: { truck: { select: { unit: true } } } } : {}),
  });
  return rows.map((r) => toJson(entity, r));
}

export async function save(entity: Entity, id: string | undefined, data: Row) {
  const d = toDb(entity, data);
  const row = id ? await delegate(entity).update({ where: { id }, data: d }) : await delegate(entity).create({ data: d });
  return row.id as string;
}

export async function truckOptions() {
  return db().truck.findMany({ where: { status: { not: "INACTIVE" } }, select: { id: true, unit: true }, orderBy: { unit: "asc" } });
}
