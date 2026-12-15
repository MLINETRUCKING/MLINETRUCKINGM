import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { AccessError, requireRole, requireUser } from "@/features/auth/access.middleware";

import { FIELDS, type Entity, type Rel } from "./fields";
import { listInput, recordInput, saveInput } from "./schemas";
import * as repo from "./server/repo";

/** Office records (drivers, fleet, brokers): owner, office, accountant. Loads: everyone, drivers only their own. */
export const listRecordsFn = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator((d: unknown) => listInput.parse(d))
  .handler(async ({ data, context }) => {
    if (context.user.role === "DRIVER" && data.entity !== "load") throw new AccessError("You don't have access to that.");
    const rels = new Set(FIELDS[data.entity].flatMap((f) => (f.rel ? [f.rel] : [])));
    const all = rels.size ? await repo.options() : null;
    const options = Object.fromEntries([...rels].map((r) => [r, all![r as Rel]]));
    return { rows: await repo.list(data.entity, context.user), options };
  });

export const saveRecordFn = createServerFn({ method: "POST" })
  .middleware([requireRole("OWNER", "OFFICE")])
  .validator((d: unknown) => {
    const { entity, id, data } = saveInput.parse(d);
    return { entity: entity as Entity, ...recordInput(entity, !id).parse({ id, data }) };
  })
  .handler(async ({ data }) => ({ id: await repo.save(data.entity, data.id, data.data) }));

export const bulkLoadStatusFn = createServerFn({ method: "POST" })
  .middleware([requireRole("OWNER", "OFFICE")])
  .validator((d: unknown) =>
    z.object({ ids: z.array(z.string().uuid()).min(1).max(2000), status: z.enum(["INVOICED", "PAID"]), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d),
  )
  .handler(async ({ data }) => ({ count: await repo.bulkLoadStatus(data.ids, data.status, data.date) }));

export const setLoadStatusFn = createServerFn({ method: "POST" })
  .middleware([requireRole("OWNER", "OFFICE")])
  .validator((d: unknown) =>
    z.object({ id: z.string().uuid(), status: z.enum(["BOOKED", "IN_TRANSIT", "DELIVERED", "INVOICED", "PAID", "CANCELLED"]) }).parse(d),
  )
  .handler(async ({ data }) => repo.setLoadStatus(data.id, data.status));

export const nextLoadNumberFn = createServerFn({ method: "GET" })
  .middleware([requireRole("OWNER", "OFFICE")])
  .handler(async () => ({ next: await repo.nextLoadNumber() }));

export const checkBrokerFn = createServerFn({ method: "GET" })
  .middleware([requireRole("OWNER", "OFFICE")])
  .validator((d: unknown) => z.object({ mc: z.string().max(20) }).parse(d))
  .handler(async ({ data }) => (await import("./server/fmcsa")).checkMc(data.mc));
