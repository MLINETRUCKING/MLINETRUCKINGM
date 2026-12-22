import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { AccessError, requireRole, requireUser } from "@/features/auth/access.middleware";

import { LINE_KINDS } from "./kinds";
import * as repo from "./server/repo";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const id = z.object({ id: z.string().uuid() });
const OFFICE = requireRole("OWNER", "OFFICE");

export const listSettlementsFn = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => ({
    rows: await repo.list(context.user),
    drivers: context.user.role === "DRIVER" ? [] : await repo.driverOptions(),
  }));

export const settlementFn = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator((d: unknown) => id.parse(d))
  .handler(async ({ data, context }) => {
    const s = await repo.detail(data.id, context.user);
    if (!s) throw new AccessError("Statement not found.");
    return s;
  });

export const createSettlementFn = createServerFn({ method: "POST" })
  .middleware([OFFICE])
  .validator((d: unknown) =>
    z.object({ driverId: z.string().uuid(), periodStart: date, periodEnd: date, payDate: date.nullable().optional(), loadIds: z.array(z.string().uuid()).max(500).optional() }).parse(d),
  )
  .handler(async ({ data }) => ({ id: await repo.create(data) }));

export const previewLoadsFn = createServerFn({ method: "GET" })
  .middleware([OFFICE])
  .validator((d: unknown) => z.object({ driverId: z.string().uuid(), periodStart: date, periodEnd: date }).parse(d))
  .handler(async ({ data }) => repo.previewLoads(data.driverId, data.periodStart, data.periodEnd));

export const addLineFn = createServerFn({ method: "POST" })
  .middleware([OFFICE])
  .validator((d: unknown) =>
    z
      .object({
        settlementId: z.string().uuid(),
        kind: z.enum(LINE_KINDS.map((k) => k[0]) as [string, ...string[]]),
        description: z.string().max(200).nullable().optional(),
        date: date.nullable().optional(),
        amount: z.coerce.number().positive().max(1_000_000),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    await repo.addLine(data);
    return { ok: true };
  });

export const removeLineFn = createServerFn({ method: "POST" })
  .middleware([OFFICE])
  .validator((d: unknown) => id.parse(d))
  .handler(async ({ data }) => {
    await repo.removeLine(data.id);
    return { ok: true };
  });

export const fetchLoadsFn = createServerFn({ method: "POST" })
  .middleware([OFFICE])
  .validator((d: unknown) => z.object({ settlementId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => ({ count: await repo.fetchLoads(data.settlementId) }));

export const setLoadFn = createServerFn({ method: "POST" })
  .middleware([OFFICE])
  .validator((d: unknown) => z.object({ settlementId: z.string().uuid(), loadId: z.string().uuid(), attach: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    await repo.setLoad(data.settlementId, data.loadId, data.attach);
    return { ok: true };
  });

export const setStatusFn = createServerFn({ method: "POST" })
  .middleware([OFFICE])
  .validator((d: unknown) => z.object({ id: z.string().uuid(), to: z.enum(["DRAFT", "APPROVED", "PAID"]) }).parse(d))
  .handler(async ({ data }) => {
    await repo.setStatus(data.id, data.to);
    return { ok: true };
  });

export const deleteSettlementFn = createServerFn({ method: "POST" })
  .middleware([OFFICE])
  .validator((d: unknown) => id.parse(d))
  .handler(async ({ data }) => {
    await repo.remove(data.id);
    return { ok: true };
  });

export const deductionsFn = createServerFn({ method: "GET" })
  .middleware([requireRole("OWNER", "OFFICE", "ACCOUNTANT")])
  .validator((d: unknown) => z.object({ driverId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => repo.deductions(data.driverId));

export const saveDeductionFn = createServerFn({ method: "POST" })
  .middleware([OFFICE])
  .validator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        driverId: z.string().uuid(),
        kind: z.enum(LINE_KINDS.map((k) => k[0]) as [string, ...string[]]),
        description: z.string().trim().max(200).nullable().optional(),
        amount: z.coerce.number().positive().max(1_000_000),
        frequency: z.enum(["PERIOD", "MONTHLY"]),
        active: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    await repo.saveDeduction(data);
    return { ok: true };
  });

export const deleteDeductionFn = createServerFn({ method: "POST" })
  .middleware([OFFICE])
  .validator((d: unknown) => id.parse(d))
  .handler(async ({ data }) => {
    await repo.deleteDeduction(data.id);
    return { ok: true };
  });

export const statementReportFn = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator((d: unknown) => id.parse(d))
  .handler(async ({ data, context }) => {
    const r = await repo.report(data.id, context.user);
    if (!r) throw new AccessError("Statement not found.");
    return r;
  });
