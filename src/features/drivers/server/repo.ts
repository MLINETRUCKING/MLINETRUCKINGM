import { db } from "@/lib/db.server";

import { stepsFor, type Phase } from "../checklists";

const iso = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
const day = (s: string) => new Date(`${s}T00:00:00Z`);

export async function detail(id: string) {
  const d = await db().driver.findUnique({
    where: { id },
    include: {
      truck: { select: { id: true, unit: true } },
      tasks: { include: { documents: { select: { id: true, name: true }, orderBy: { createdAt: "desc" } } } },
      compliance: { select: { id: true, kind: true, dueDate: true, notes: true }, orderBy: { dueDate: "asc" } },
      settlements: { select: { id: true, number: true, periodEnd: true, net: true, status: true }, orderBy: { periodEnd: "desc" }, take: 8 },
      _count: { select: { loads: true } },
    },
  });
  if (!d) return null;
  const phases = (["ONBOARD", "OFFBOARD"] as Phase[])
    .filter((p) => d.tasks.some((t) => t.phase === p))
    .map((phase) => {
      const steps = stepsFor(phase, d.type).map((s) => {
        const t = d.tasks.find((x) => x.phase === phase && x.key === s.key);
        return { ...s, taskId: t?.id ?? null, doneOn: iso(t?.doneOn), expiresOn: iso(t?.expiresOn), notes: t?.notes ?? null, docs: t?.documents ?? [] };
      });
      return { phase, steps, done: steps.filter((s) => s.doneOn).length, total: steps.length };
    });
  return {
    id: d.id,
    name: d.name,
    type: d.type,
    stage: d.stage,
    active: d.active,
    phone: d.phone,
    email: d.email,
    hiredOn: iso(d.hiredOn),
    terminatedOn: iso(d.terminatedOn),
    terminationReason: d.terminationReason,
    truck: d.truck,
    cdlExpires: iso(d.cdlExpires),
    medicalExpires: iso(d.medicalExpires),
    pay: `${d.payType === "PERCENT" ? `${d.payRate.toString()}% of gross` : d.payType === "PER_MILE" ? `$${d.payRate.toString()}/mile` : `$${d.payRate.toString()}/load`} · ${d.payPeriod === "WEEKLY" ? "weekly" : "every two weeks"}`,
    loads: d._count.loads,
    phases,
    compliance: d.compliance.map((c) => ({ id: c.id, kind: c.kind, dueDate: iso(c.dueDate)!, notes: c.notes })),
    settlements: d.settlements.map((s) => ({ id: s.id, number: s.number, periodEnd: iso(s.periodEnd)!, net: s.net.toFixed(2), status: s.status })),
  };
}

/** Start onboarding or offboarding: create the checklist rows (idempotent) and move the stage. */
export async function startPhase(driverId: string, phase: Phase, info: { date?: string | null; reason?: string | null }) {
  await db().$transaction(async (tx) => {
    const d = await tx.driver.findUniqueOrThrow({ where: { id: driverId }, select: { type: true } });
    for (const s of stepsFor(phase, d.type)) {
      await tx.driverTask.upsert({ where: { driverId_phase_key: { driverId, phase, key: s.key } }, create: { driverId, phase, key: s.key }, update: {} });
    }
    if (phase === "ONBOARD") {
      await tx.driver.update({ where: { id: driverId }, data: { stage: "ONBOARDING", hiredOn: info.date ? day(info.date) : undefined } });
    } else {
      const last = info.date ? day(info.date) : new Date();
      await tx.driver.update({ where: { id: driverId }, data: { stage: "OFFBOARDING", terminatedOn: last, terminationReason: info.reason ?? null } });
      const keep = new Date(last);
      keep.setUTCFullYear(keep.getUTCFullYear() + 3);
      await tx.driverTask.update({ where: { driverId_phase_key: { driverId, phase, key: "dq_retention" } }, data: { expiresOn: keep } });
      await tx.driverTask.update({ where: { driverId_phase_key: { driverId, phase, key: "notice" } }, data: { doneOn: new Date(), notes: info.reason ?? null } });
    }
  });
}

/** Tick a step. Medical card / CDL expiry dates also update the driver profile so reminders stay right. */
export async function setTask(input: { taskId: string; done: boolean; expiresOn?: string | null; notes?: string | null }) {
  await db().$transaction(async (tx) => {
    const t = await tx.driverTask.update({
      where: { id: input.taskId },
      data: { doneOn: input.done ? new Date() : null, expiresOn: input.expiresOn ? day(input.expiresOn) : input.expiresOn === null ? null : undefined, notes: input.notes ?? undefined },
    });
    if (input.expiresOn && t.phase === "ONBOARD" && (t.key === "medical" || t.key === "cdl")) {
      await tx.driver.update({ where: { id: t.driverId }, data: t.key === "medical" ? { medicalExpires: day(input.expiresOn) } : { cdlExpires: day(input.expiresOn) } });
    }
  });
}

/** Finish a phase: onboarding -> active; offboarding -> former driver (inactive, truck unassigned). */
export async function finishPhase(driverId: string, phase: Phase) {
  await db().driver.update({
    where: { id: driverId },
    data: phase === "ONBOARD" ? { stage: "ACTIVE", active: true } : { stage: "TERMINATED", active: false, truckId: null },
  });
}

// ————— inspections —————

export async function unit(kind: "truck" | "trailer", id: string) {
  const include = { inspections: { include: { documents: { select: { id: true, name: true } } }, orderBy: { date: "desc" as const } } };
  const u = kind === "truck" ? await db().truck.findUnique({ where: { id }, include }) : await db().trailer.findUnique({ where: { id }, include });
  if (!u) return null;
  return {
    id: u.id,
    kind,
    unit: u.unit,
    annualInspection: iso(u.annualInspection),
    registrationExpires: iso(u.registrationExpires),
    status: u.status,
    inspections: u.inspections.map((i) => ({
      id: i.id,
      date: iso(i.date)!,
      type: i.type,
      result: i.result,
      level: i.level,
      location: i.location,
      inspector: i.inspector,
      reportNo: i.reportNo,
      defects: i.defects,
      notes: i.notes,
      docs: i.documents,
    })),
  };
}

/**
 * Log an inspection. A passed annual or PM inspection sets the next one due:
 * every 4 months for owner-operator units, every 12 months for company units.
 * Out-of-service marks the unit.
 */
export async function addInspection(input: {
  kind: "truck" | "trailer";
  unitId: string;
  date: string;
  type: string;
  result: string;
  level?: string | null;
  location?: string | null;
  inspector?: string | null;
  reportNo?: string | null;
  defects?: string | null;
  notes?: string | null;
}) {
  return db().$transaction(async (tx) => {
    const { kind, unitId, ...rest } = input;
    const row = await tx.inspection.create({ data: { ...rest, date: day(input.date), truckId: kind === "truck" ? unitId : null, trailerId: kind === "trailer" ? unitId : null } });
    const owner =
      kind === "truck"
        ? (await tx.truck.findUniqueOrThrow({ where: { id: unitId }, select: { ownership: true } })).ownership
        : (await tx.trailer.findUniqueOrThrow({ where: { id: unitId }, select: { ownership: true } })).ownership;
    const next = new Date(day(input.date));
    next.setUTCMonth(next.getUTCMonth() + inspectionMonths(owner));
    const data = {
      ...((input.type === "ANNUAL" || input.type === "PM") && input.result !== "OOS" ? { annualInspection: next } : {}),
      ...(input.result === "OOS" ? { status: "OUT_OF_SERVICE" as const } : {}),
    };
    if (Object.keys(data).length) {
      if (kind === "truck") await tx.truck.update({ where: { id: unitId }, data });
      else await tx.trailer.update({ where: { id: unitId }, data });
    }
    return row.id;
  });
}

export function inspectionMonths(ownership: string) {
  return ownership === "OWNER_OPERATOR" ? 4 : 12;
}

export async function deleteInspection(id: string) {
  await db().inspection.delete({ where: { id } });
}
