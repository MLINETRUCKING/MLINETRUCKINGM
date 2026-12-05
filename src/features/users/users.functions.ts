import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireRole } from "@/features/auth/access.middleware";
import { ROLES } from "@/features/auth/roles";

import * as repo from "./server/repo";

const OWNER = requireRole("OWNER");
const role = z.enum(ROLES);

export const listUsersFn = createServerFn({ method: "GET" })
  .middleware([OWNER])
  .handler(async () => repo.list());

export const createUserFn = createServerFn({ method: "POST" })
  .middleware([OWNER])
  .validator((d: unknown) => z.object({ name: z.string().trim().min(1).max(100), email: z.string().trim().email(), role, driverId: z.string().uuid().nullable().optional() }).parse(d))
  .handler(async ({ data }) => repo.create(data));

export const updateUserFn = createServerFn({ method: "POST" })
  .middleware([OWNER])
  .validator((d: unknown) => z.object({ id: z.string().uuid(), role, active: z.boolean(), driverId: z.string().uuid().nullable().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    await repo.update(context.user.id, data);
    return { ok: true };
  });

export const resetPasswordFn = createServerFn({ method: "POST" })
  .middleware([OWNER])
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => repo.resetPassword(data.id));
