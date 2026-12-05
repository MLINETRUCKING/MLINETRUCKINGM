import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireRole } from "@/features/auth/access.middleware";

import * as repo from "./server/repo";

const MONEY = requireRole("OWNER", "ACCOUNTANT", "OFFICE");

export const overviewFn = createServerFn({ method: "GET" })
  .middleware([MONEY])
  .validator((d: unknown) => z.object({ year: z.number().int().min(2020).max(2100) }).parse(d))
  .handler(async ({ data }) => repo.overview(data.year));

export const receivablesFn = createServerFn({ method: "GET" })
  .middleware([MONEY])
  .handler(async () => repo.receivables());
