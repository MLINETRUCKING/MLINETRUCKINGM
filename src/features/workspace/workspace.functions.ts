import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireAccess } from "../auth/server/membership";
import { kindSchema } from "./schemas";
import {
  assignDocumentNumber,
  deleteRecord,
  loadWorkspace,
  memberInfo,
  replaceRecords,
  resetWorkspace,
  saveRecord,
  updateSettings,
} from "./server/workspace.service";

/** Server functions (RPC) the console calls. All run on the server; inputs are validated. */

export const getWorkspace = createServerFn({ method: "GET" })
  .middleware([requireAccess])
  .handler(async ({ context }) => ({
    member: memberInfo(context.access),
    state: await loadWorkspace(context.access),
  }));

export const saveRecordFn = createServerFn({ method: "POST" })
  .middleware([requireAccess])
  .validator(z.object({ kind: kindSchema, row: z.record(z.string(), z.unknown()) }))
  .handler(async ({ data, context }) => {
    await saveRecord(context.access, data.kind, data.row);
    return { ok: true as const };
  });

export const deleteRecordFn = createServerFn({ method: "POST" })
  .middleware([requireAccess])
  .validator(z.object({ kind: kindSchema, id: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    await deleteRecord(context.access, data.kind, data.id);
    return { ok: true as const };
  });

export const replaceRecordsFn = createServerFn({ method: "POST" })
  .middleware([requireAccess])
  .validator(z.object({ kind: kindSchema, rows: z.array(z.record(z.string(), z.unknown())).max(5000) }))
  .handler(async ({ data, context }) => {
    await replaceRecords(context.access, data.kind, data.rows);
    return { ok: true as const };
  });

export const saveSettingsFn = createServerFn({ method: "POST" })
  .middleware([requireAccess])
  .validator(z.record(z.string(), z.unknown()))
  .handler(async ({ data, context }) => {
    await updateSettings(context.access, data);
    return { ok: true as const };
  });

export const assignDocNumberFn = createServerFn({ method: "POST" })
  .middleware([requireAccess])
  .validator(z.object({ loadId: z.string().min(1).max(64), kind: z.enum(["invoice", "receipt"]) }))
  .handler(async ({ data, context }) => ({ number: await assignDocumentNumber(context.access, data.loadId, data.kind) }));

export const resetWorkspaceFn = createServerFn({ method: "POST" })
  .middleware([requireAccess])
  .handler(async ({ context }) => {
    await resetWorkspace(context.access);
    return { ok: true as const };
  });
