import { createServerFn } from "@tanstack/react-start";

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
