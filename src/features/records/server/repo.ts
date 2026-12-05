import { db } from "@/lib/db.server";

import type { RecordKind } from "../categories";

const iso = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
const money = (d: { toFixed: (n: number) => string } | null | undefined) => (d ? d.toFixed(2) : "0.00");
const MAINT = ["REPAIR", "MAINTENANCE", "TIRES"];

const ownerKey = { driver: "driverId", truck: "truckId", trailer: "trailerId" } as const;

/** Spans of use from loads: who drove what, first and last pickup, load count, gross. */
async function spans(kind: RecordKind, id: string, by: "driverId" | "truckId" | "trailerId") {
  const rows = await db().load.groupBy({
    by: [by],
    where: { [ownerKey[kind]]: id, [by]: { not: null } },
    _min: { pickupDate: true },
    _max: { pickupDate: true },
    _count: { _all: true },
    _sum: { rate: true },
  });
  const ids = rows.map((r) => r[by] as string);
  const names =
    by === "driverId"
      ? await db().driver.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })
      : by === "truckId"
        ? (await db().truck.findMany({ where: { id: { in: ids } }, select: { id: true, unit: true } })).map((t) => ({ id: t.id, name: `Truck ${t.unit}` }))
        : (await db().trailer.findMany({ where: { id: { in: ids } }, select: { id: true, unit: true } })).map((t) => ({ id: t.id, name: `Trailer ${t.unit}` }));
  return rows
    .map((r) => ({
      id: r[by] as string,
      name: names.find((n) => n.id === r[by])?.name ?? "—",
      from: iso(r._min.pickupDate),
      to: iso(r._max.pickupDate),
      loads: r._count._all,
      gross: money(r._sum.rate),
    }))
    .sort((a, b) => (b.to ?? "").localeCompare(a.to ?? ""));
}

async function recentLoads(kind: RecordKind, id: string) {
  const loads = await db().load.findMany({
    where: { [ownerKey[kind]]: id },
    orderBy: [{ pickupDate: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    take: 15,
    select: { id: true, loadNumber: true, lane: true, pickupDate: true, rate: true, status: true },
  });
  return loads.map((l) => ({ id: l.id, loadNumber: l.loadNumber, lane: l.lane, pickupDate: iso(l.pickupDate), rate: money(l.rate), status: l.status }));
}

async function inspections(kind: "truck" | "trailer", id: string) {
  const r = await db().inspection.findMany({ where: { [ownerKey[kind]]: id }, orderBy: { date: "desc" }, take: 30, select: { id: true, date: true, type: true, result: true } });
  return r.map((i) => ({ id: i.id, date: iso(i.date)!, type: i.type, result: i.result }));
}

export async function history(kind: RecordKind, id: string) {
  if (kind === "driver") {
    const d = await db().driver.findUnique({
      where: { id },
      select: {
        hiredOn: true,
        terminatedOn: true,
        terminationReason: true,
        stage: true,
        truck: { select: { id: true, unit: true } },
        settlements: { orderBy: { periodEnd: "desc" }, take: 30, select: { id: true, number: true, periodStart: true, periodEnd: true, gross: true, net: true, status: true } },
      },
    });
    if (!d) return null;
    const events = [
      d.hiredOn ? { date: iso(d.hiredOn)!, text: "Hired / onboarding started" } : null,
      d.terminatedOn ? { date: iso(d.terminatedOn)!, text: `Left${d.terminationReason ? `: ${d.terminationReason}` : ""}` } : null,
    ].filter((e): e is { date: string; text: string } => e !== null);
    return {
      kind,
      current: d.truck ? `Truck ${d.truck.unit}` : null,
      events,
      used: { label: "Trucks driven", rows: await spans(kind, id, "truckId") },
      used2: { label: "Trailers pulled", rows: await spans(kind, id, "trailerId") },
      settlements: d.settlements.map((s) => ({ id: s.id, number: s.number, period: `${iso(s.periodStart)} – ${iso(s.periodEnd)}`, gross: money(s.gross), net: money(s.net), status: s.status })),
      inspections: [],
      maintenance: null,
      loads: await recentLoads(kind, id),
    };
  }
  if (kind === "truck") {
    const t = await db().truck.findUnique({ where: { id }, select: { drivers: { select: { name: true } } } });
    if (!t) return null;
    const exp = await db().expense.findMany({ where: { truckId: id, category: { in: MAINT } }, orderBy: { date: "desc" }, take: 30, select: { id: true, date: true, category: true, vendor: true, amount: true } });
    const total = await db().expense.aggregate({ where: { truckId: id, category: { in: MAINT } }, _sum: { amount: true } });
    return {
      kind,
      current: t.drivers.map((x) => x.name).join(", ") || null,
      events: [],
      used: { label: "Drivers", rows: await spans(kind, id, "driverId") },
      used2: { label: "Trailers pulled", rows: await spans(kind, id, "trailerId") },
      settlements: [],
      inspections: await inspections("truck", id),
      maintenance: { total: money(total._sum.amount), rows: exp.map((e) => ({ id: e.id, date: iso(e.date)!, category: e.category, vendor: e.vendor, amount: money(e.amount) })) },
      loads: await recentLoads(kind, id),
    };
  }
  const tr = await db().trailer.findUnique({ where: { id }, select: { id: true } });
  if (!tr) return null;
  return {
    kind,
    current: null,
    events: [],
    used: { label: "Drivers", rows: await spans(kind, id, "driverId") },
    used2: { label: "Trucks", rows: await spans(kind, id, "truckId") },
    settlements: [],
    inspections: await inspections("trailer", id),
    maintenance: null,
    loads: await recentLoads(kind, id),
  };
}

const docSelect = { id: true, name: true, size: true, createdAt: true, category: true, title: true, groupId: true, version: true, note: true } as const;

/** Filed documents grouped into versions (newest first), plus files attached elsewhere (onboarding, compliance, inspections). */
export async function files(kind: RecordKind, id: string) {
  const own = await db().document.findMany({ where: { [ownerKey[kind]]: id }, orderBy: [{ version: "desc" }, { createdAt: "desc" }], select: docSelect });
  const groups = new Map<string, typeof own>();
  for (const d of own) {
    const g = d.groupId ?? d.id;
    groups.set(g, [...(groups.get(g) ?? []), d]);
  }
  const filed = [...groups.entries()].map(([groupId, v]) => ({
    groupId,
    category: v[0].category,
    title: v[0].title ?? v[0].name,
    versions: v.map((d) => ({ id: d.id, name: d.name, version: d.version, date: iso(d.createdAt)!, note: d.note, size: d.size })),
  }));
  const linkedWhere =
    kind === "driver"
      ? { OR: [{ task: { driverId: id } }, { item: { driverId: id } }] }
      : { OR: [{ inspection: { [ownerKey[kind]]: id } }, { item: { [ownerKey[kind]]: id } }] };
  const linked = await db().document.findMany({
    where: linkedWhere,
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, name: true, createdAt: true, task: { select: { key: true } }, item: { select: { kind: true } }, inspection: { select: { type: true, date: true } } },
  });
  return {
    filed,
    linked: linked.map((d) => ({
      id: d.id,
      name: d.name,
      date: iso(d.createdAt)!,
      from: d.task ? `Onboarding: ${d.task.key}` : d.item ? `Compliance: ${d.item.kind}` : d.inspection ? `Inspection ${iso(d.inspection.date)}` : "",
    })),
  };
}

/** File a document; with groupId it becomes the next version of that document. */
export async function addFile(kind: RecordKind, id: string, file: File, meta: { category: string; title?: string | null; groupId?: string | null; note?: string | null }, userId: string) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return db().$transaction(async (tx) => {
    let version = 1;
    let category = meta.category;
    let title = meta.title || file.name;
    if (meta.groupId) {
      const prev = await tx.document.findFirst({
        where: { [ownerKey[kind]]: id, OR: [{ groupId: meta.groupId }, { id: meta.groupId }] },
        orderBy: { version: "desc" },
        select: { version: true, category: true, title: true },
      });
      if (!prev) throw new Error("Document not found.");
      version = prev.version + 1;
      category = prev.category ?? category;
      title = prev.title ?? title;
    }
    const doc = await tx.document.create({
      data: {
        [ownerKey[kind]]: id,
        name: file.name.slice(0, 200),
        mimeType: file.type || "application/octet-stream",
        size: bytes.byteLength,
        data: bytes,
        uploadedById: userId,
        category,
        title: title.slice(0, 200),
        groupId: meta.groupId ?? null,
        version,
        note: meta.note ?? null,
      },
      select: { id: true },
    });
    // First version is its own group.
    if (!meta.groupId) await tx.document.update({ where: { id: doc.id }, data: { groupId: doc.id } });
    return doc.id;
  });
}
