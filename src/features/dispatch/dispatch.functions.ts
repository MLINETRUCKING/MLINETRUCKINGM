import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireRole } from "@/features/auth/access.middleware";

import * as repo from "./server/repo";

export const boardFn = createServerFn({ method: "GET" })
  .middleware([requireRole("OWNER", "OFFICE", "ACCOUNTANT")])
  .validator((d: unknown) => z.object({ weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d))
  .handler(async ({ data }) => repo.board(data.weekStart));
