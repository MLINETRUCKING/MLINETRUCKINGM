import { createServerFn } from "@tanstack/react-start";

import { requireRole } from "@/features/auth/access.middleware";

import type { Entity } from "./fields";
import { listInput, recordInput, saveInput } from "./schemas";
import * as repo from "./server/repo";

/** Drivers and fleet are office records: owner, office and (read-only) accountant. */
export const listRecordsFn = createServerFn({ method: "GET" })
  .middleware([requireRole("OWNER", "OFFICE", "ACCOUNTANT")])
  .validator((d: unknown) => listInput.parse(d))
  .handler(async ({ data }) => ({
    rows: await repo.list(data.entity),
    trucks: data.entity === "driver" ? await repo.truckOptions() : [],
  }));

export const saveRecordFn = createServerFn({ method: "POST" })
  .middleware([requireRole("OWNER", "OFFICE")])
  .validator((d: unknown) => {
    const { entity, id, data } = saveInput.parse(d);
    return { entity: entity as Entity, ...recordInput(entity).parse({ id, data }) };
  })
  .handler(async ({ data }) => ({ id: await repo.save(data.entity, data.id, data.data) }));
