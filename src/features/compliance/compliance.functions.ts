import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireRole, requireUser } from "@/features/auth/access.middleware";

import { idInput, itemInput, MAX_UPLOAD } from "./schemas";
import * as repo from "./server/repo";

export const complianceFn = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const data = await repo.entries(context.user);
    const options = context.user.role === "DRIVER" ? { DRIVER: [], TRUCK: [], TRAILER: [] } : await repo.options();
    return { ...data, options };
  });

export const complianceSummaryFn = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => repo.summary(context.user));

export const saveItemFn = createServerFn({ method: "POST" })
  .middleware([requireRole("OWNER", "OFFICE")])
  .validator((d: unknown) => itemInput.parse(d))
  .handler(async ({ data }) => ({ id: await repo.saveItem(data) }));

export const renewFieldFn = createServerFn({ method: "POST" })
  .middleware([requireRole("OWNER", "OFFICE")])
  .validator((d: unknown) =>
    z.object({ subject: z.enum(["DRIVER", "TRUCK", "TRAILER"]), id: z.string().uuid(), kind: z.string(), dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d),
  )
  .handler(async ({ data }) => {
    await repo.renewField(data.subject, data.id, data.kind, data.dueDate);
    return { ok: true };
  });

export const deleteItemFn = createServerFn({ method: "POST" })
  .middleware([requireRole("OWNER", "OFFICE")])
  .validator((d: unknown) => idInput.parse(d))
  .handler(async ({ data }) => {
    await repo.deleteItem(data.id);
    return { ok: true };
  });

export const uploadFn = createServerFn({ method: "POST" })
  .middleware([requireRole("OWNER", "OFFICE")])
  .validator((d: unknown) => {
    if (!(d instanceof FormData)) throw new Error("Expected a file upload.");
    const id = (k: string) => (d.get(k) ? z.string().uuid().parse(d.get(k)) : undefined);
    const target = { itemId: id("itemId"), taskId: id("taskId"), inspectionId: id("inspectionId") };
    if (Object.values(target).filter(Boolean).length !== 1) throw new Error("Attach the file to one item.");
    const file = d.get("file");
    if (!(file instanceof File) || file.size === 0) throw new Error("Choose a file.");
    if (file.size > MAX_UPLOAD) throw new Error("Files can be up to 5 MB.");
    return { target, file };
  })
  .handler(async ({ data, context }) => ({ id: await repo.addDocument(data.target, data.file, context.user.id) }));
