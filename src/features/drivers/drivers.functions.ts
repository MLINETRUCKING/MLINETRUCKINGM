import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { AccessError, requireRole } from "@/features/auth/access.middleware";

import { INSPECTION_RESULTS, INSPECTION_TYPES } from "./checklists";
import * as repo from "./server/repo";

const READ = requireRole("OWNER", "OFFICE", "ACCOUNTANT");
const WRITE = requireRole("OWNER", "OFFICE");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const phase = z.enum(["ONBOARD", "OFFBOARD"]);
const opt = (max: number) => z.string().trim().max(max).nullable().optional();

export const driverDetailFn = createServerFn({ method: "GET" })
  .middleware([READ])
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const d = await repo.detail(data.id);
    if (!d) throw new AccessError("Driver not found.");
    return d;
  });

export const startPhaseFn = createServerFn({ method: "POST" })
  .middleware([WRITE])
  .validator((d: unknown) => z.object({ driverId: z.string().uuid(), phase, date: date.nullable().optional(), reason: opt(500) }).parse(d))
  .handler(async ({ data }) => {
    await repo.startPhase(data.driverId, data.phase, data);
    return { ok: true };
  });

export const setTaskFn = createServerFn({ method: "POST" })
  .middleware([WRITE])
  .validator((d: unknown) => z.object({ taskId: z.string().uuid(), done: z.boolean(), expiresOn: date.nullable().optional(), notes: opt(1000) }).parse(d))
  .handler(async ({ data }) => {
    await repo.setTask(data);
    return { ok: true };
  });

export const finishPhaseFn = createServerFn({ method: "POST" })
  .middleware([WRITE])
  .validator((d: unknown) => z.object({ driverId: z.string().uuid(), phase }).parse(d))
  .handler(async ({ data }) => {
    await repo.finishPhase(data.driverId, data.phase);
    return { ok: true };
  });

const kind = z.enum(["truck", "trailer"]);

export const unitFn = createServerFn({ method: "GET" })
  .middleware([READ])
  .validator((d: unknown) => z.object({ kind, id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const u = await repo.unit(data.kind, data.id);
    if (!u) throw new AccessError("Not found.");
    return u;
  });

export const addInspectionFn = createServerFn({ method: "POST" })
  .middleware([WRITE])
  .validator((d: unknown) =>
    z
      .object({
        kind,
        unitId: z.string().uuid(),
        date,
        type: z.enum(INSPECTION_TYPES.map((t) => t[0]) as [string, ...string[]]),
        result: z.enum(INSPECTION_RESULTS.map((t) => t[0]) as [string, ...string[]]),
        level: opt(20),
        location: opt(200),
        inspector: opt(200),
        reportNo: opt(100),
        defects: opt(2000),
        notes: opt(2000),
      })
      .parse(d),
  )
  .handler(async ({ data }) => ({ id: await repo.addInspection(data) }));

export const deleteInspectionFn = createServerFn({ method: "POST" })
  .middleware([WRITE])
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    await repo.deleteInspection(data.id);
    return { ok: true };
  });
