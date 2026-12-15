import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireRole } from "@/features/auth/access.middleware";

import * as repo from "./server/repo";

const quarter = z.string().regex(/^\d{4}-Q[1-4]$/);
const state = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/);

export const iftaFn = createServerFn({ method: "GET" })
  .middleware([requireRole("OWNER", "OFFICE", "ACCOUNTANT")])
  .validator((d: unknown) => z.object({ quarter }).parse(d))
  .handler(async ({ data }) => repo.quarter(data.quarter));

export const setIftaMilesFn = createServerFn({ method: "POST" })
  .middleware([requireRole("OWNER", "OFFICE")])
  .validator((d: unknown) =>
    z
      .object({
        quarter,
        truckId: z.string().uuid().nullable(),
        rows: z.array(z.object({ state, miles: z.number().int().min(0).max(10_000_000) })).max(70),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    await repo.setMiles(data.quarter, data.truckId, data.rows);
    return { ok: true };
  });

export const setIftaRatesFn = createServerFn({ method: "POST" })
  .middleware([requireRole("OWNER", "OFFICE")])
  .validator((d: unknown) =>
    z.object({ quarter, rows: z.array(z.object({ state, rate: z.number().min(0).max(5).nullable() })).max(70) }).parse(d),
  )
  .handler(async ({ data }) => {
    await repo.setRates(data.quarter, data.rows);
    return { ok: true };
  });
