import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { AccessError, requireRole } from "@/features/auth/access.middleware";

import { DOC_CATEGORIES } from "./categories";
import * as repo from "./server/repo";

const MAX_UPLOAD = 5 * 1024 * 1024;
const kind = z.enum(["driver", "truck", "trailer"]);
const target = z.object({ kind, id: z.string().uuid() });
const READ = requireRole("OWNER", "OFFICE", "ACCOUNTANT");

export const recordHistoryFn = createServerFn({ method: "GET" })
  .middleware([READ])
  .validator((d: unknown) => target.parse(d))
  .handler(async ({ data }) => {
    const h = await repo.history(data.kind, data.id);
    if (!h) throw new AccessError("Not found.");
    return h;
  });

export const recordFilesFn = createServerFn({ method: "GET" })
  .middleware([READ])
  .validator((d: unknown) => target.parse(d))
  .handler(async ({ data }) => repo.files(data.kind, data.id));

export const uploadRecordFileFn = createServerFn({ method: "POST" })
  .middleware([requireRole("OWNER", "OFFICE")])
  .validator((d: unknown) => {
    if (!(d instanceof FormData)) throw new Error("Expected a file upload.");
    const str = (k: string) => (d.get(k) ? String(d.get(k)).trim() : null);
    const t = target.parse({ kind: d.get("kind"), id: d.get("id") });
    const category = z.enum(DOC_CATEGORIES[t.kind].map((c) => c[0]) as [string, ...string[]]).parse(d.get("category") ?? "OTHER");
    const groupId = str("groupId") ? z.string().uuid().parse(str("groupId")) : null;
    const title = z.string().max(200).nullable().parse(str("title"));
    const note = z.string().max(500).nullable().parse(str("note"));
    const file = d.get("file");
    if (!(file instanceof File) || file.size === 0) throw new Error("Choose a file.");
    if (file.size > MAX_UPLOAD) throw new Error("Files can be up to 5 MB.");
    return { ...t, category, groupId, title, note, file };
  })
  .handler(async ({ data, context }) => ({
    id: await repo.addFile(data.kind, data.id, data.file, data, context.user.id),
  }));
