import { db } from "@/lib/db.server";
import type { Role } from "@/features/auth/roles";

import { FIELD_KINDS, kindLabel, type Subject } from "../kinds";

export interface Entry {
  key: string;
  itemId: string | null;
  subject: Subject;
  subjectId: string | null;
  subjectName: string;
  kind: string;
  label: string;
  dueDate: string;
  days: number;
  notes: string | null;
  docs: { id: string; name: string }[];
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
function daysUntil(d: Date) {
  const today = new Date();
  const t = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((d.getTime() - t) / 86_400_000);
}

/** Every dated item, soonest first. Drivers only get their own. */
export async function entries(user: { id: string; role: Role }) {
  const own = user.role === "DRIVER";
  const driverWhere = own ? { userId: user.id } : { active: true };
  const [drivers, trucks, trailers, items] = await Promise.all([
    db().driver.findMany({ where: driverWhere, select: { id: true, name: true, stage: true, cdlExpires: true, medicalExpires: true } }),
    own ? [] : db().truck.findMany({ where: { status: { not: "INACTIVE" } }, select: { id: true, unit: true, annualInspection: true, registrationExpires: true } }),
    own ? [] : db().trailer.findMany({
          where: { status: { not: "INACTIVE" } },
          select: { id: true, unit: true, annualInspection: true, registrationExpires: true, insuranceExpires: true, rentalEnds: true },
        }),
    db().complianceItem.findMany({
      where: own ? { driver: { userId: user.id } } : {},
      include: {
        driver: { select: { name: true } },
        truck: { select: { unit: true } },
        trailer: { select: { unit: true } },
        documents: { select: { id: true, name: true }, orderBy: { createdAt: "desc" } },
      },
    }),
  ]);

  const out: Entry[] = [];
  const field = (subject: Subject, id: string, name: string, kind: string, d: Date | null) => {
    if (!d) return;
    out.push({ key: `${id}:${kind}`, itemId: null, subject, subjectId: id, subjectName: name, kind, label: FIELD_KINDS[kind]!, dueDate: iso(d), days: daysUntil(d), notes: null, docs: [] });
  };
  for (const d of drivers) {
    field("DRIVER", d.id, d.name, "cdlExpires", d.cdlExpires);
    field("DRIVER", d.id, d.name, "medicalExpires", d.medicalExpires);
  }
  for (const t of trucks) {
    field("TRUCK", t.id, `Truck ${t.unit}`, "annualInspection", t.annualInspection);
    field("TRUCK", t.id, `Truck ${t.unit}`, "registrationExpires", t.registrationExpires);
  }
  for (const t of trailers) {
    field("TRAILER", t.id, `Trailer ${t.unit}`, "annualInspection", t.annualInspection);
    field("TRAILER", t.id, `Trailer ${t.unit}`, "registrationExpires", t.registrationExpires);
    field("TRAILER", t.id, `Trailer ${t.unit}`, "insuranceExpires", t.insuranceExpires);
    field("TRAILER", t.id, `Trailer ${t.unit}`, "rentalEnds", t.rentalEnds);
  }
  for (const i of items) {
    const subject = i.subject as Subject;
    out.push({
      key: i.id,
      itemId: i.id,
      subject,
      subjectId: i.driverId ?? i.truckId ?? i.trailerId,
      subjectName: i.driver?.name ?? (i.truck ? `Truck ${i.truck.unit}` : i.trailer ? `Trailer ${i.trailer.unit}` : "Company"),
      kind: i.kind,
      label: kindLabel(subject, i.kind),
      dueDate: iso(i.dueDate),
      days: daysUntil(i.dueDate),
      notes: i.notes,
      docs: i.documents,
    });
  }
  out.sort((a, b) => a.days - b.days);

  // A driver is not cleared when any of their own items is past due.
  const blocked = new Map<string, { id: string; name: string; reasons: string[] }>();
  for (const e of out) {
    if (e.subject !== "DRIVER" || e.days >= 0 || !e.subjectId) continue;
    const b = blocked.get(e.subjectId) ?? { id: e.subjectId, name: e.subjectName, reasons: [] };
    b.reasons.push(e.label);
    blocked.set(e.subjectId, b);
  }
  // Drivers still being onboarded are not cleared until the checklist is finished.
  for (const d of drivers) {
    if (d.stage !== "ONBOARDING" && d.stage !== "APPLICANT") continue;
    const b = blocked.get(d.id) ?? { id: d.id, name: d.name, reasons: [] };
    b.reasons.push("Onboarding not finished");
    blocked.set(d.id, b);
  }
  return { entries: out, notCleared: [...blocked.values()] };
}

export async function options() {
  const [drivers, trucks, trailers] = await Promise.all([
    db().driver.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db().truck.findMany({ select: { id: true, unit: true }, orderBy: { unit: "asc" } }),
    db().trailer.findMany({ select: { id: true, unit: true }, orderBy: { unit: "asc" } }),
  ]);
  return {
    DRIVER: drivers.map((d) => ({ id: d.id, label: d.name })),
    TRUCK: trucks.map((t) => ({ id: t.id, label: `Truck ${t.unit}` })),
    TRAILER: trailers.map((t) => ({ id: t.id, label: `Trailer ${t.unit}` })),
  };
}

export async function saveItem(input: { id?: string; subject: Subject; subjectId?: string | null; kind: string; dueDate: string; notes?: string | null }) {
  const link = {
    driverId: input.subject === "DRIVER" ? input.subjectId ?? null : null,
    truckId: input.subject === "TRUCK" ? input.subjectId ?? null : null,
    trailerId: input.subject === "TRAILER" ? input.subjectId ?? null : null,
  };
  if (input.subject !== "COMPANY" && !input.subjectId) throw new Error("Pick who this is for.");
  const data = { subject: input.subject, kind: input.kind, dueDate: new Date(`${input.dueDate}T00:00:00Z`), notes: input.notes ?? null, ...link };
  const row = input.id ? await db().complianceItem.update({ where: { id: input.id }, data }) : await db().complianceItem.create({ data });
  return row.id;
}

/** Renew a date kept on a driver/truck/trailer record. */
export async function renewField(subject: Subject, id: string, kind: string, dueDate: string) {
  const d = new Date(`${dueDate}T00:00:00Z`);
  if (subject === "DRIVER" && (kind === "cdlExpires" || kind === "medicalExpires")) await db().driver.update({ where: { id }, data: { [kind]: d } });
  else if (subject === "TRUCK" && (kind === "annualInspection" || kind === "registrationExpires")) await db().truck.update({ where: { id }, data: { [kind]: d } });
  else if (subject === "TRAILER" && ["annualInspection", "registrationExpires", "insuranceExpires", "rentalEnds"].includes(kind)) await db().trailer.update({ where: { id }, data: { [kind]: d } });
  else throw new Error("That date can't be renewed here.");
}

export async function deleteItem(id: string) {
  await db().complianceItem.delete({ where: { id } });
}

export async function addDocument(target: { itemId?: string; taskId?: string; inspectionId?: string }, file: File, userId: string) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await db().document.create({
    data: { ...target, name: file.name.slice(0, 200), mimeType: file.type || "application/octet-stream", size: bytes.byteLength, data: bytes, uploadedById: userId },
    select: { id: true },
  });
  return doc.id;
}

export async function getDocument(id: string, user: { id: string; role: Role }) {
  const doc = await db().document.findUnique({
    where: { id },
    include: { item: { select: { driver: { select: { userId: true } } } }, task: { select: { driver: { select: { userId: true } } } }, driver: { select: { userId: true } } },
  });
  if (!doc) return null;
  if (user.role === "DRIVER" && (doc.item?.driver?.userId ?? doc.task?.driver.userId ?? doc.driver?.userId) !== user.id) return null;
  return doc;
}

export async function summary(user: { id: string; role: Role }) {
  const { entries: e, notCleared } = await entries(user);
  return {
    overdue: e.filter((x) => x.days < 0).length,
    week: e.filter((x) => x.days >= 0 && x.days <= 7).length,
    month: e.filter((x) => x.days > 7 && x.days <= 30).length,
    notCleared: notCleared.length,
    next: e.filter((x) => x.days <= 30).slice(0, 5),
  };
}
