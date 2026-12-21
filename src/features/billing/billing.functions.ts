import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { AccessError, requireRole, requireWriter } from "@/features/auth/access.middleware";

import * as repo from "./server/repo";

const opt = (max: number) => z.string().trim().max(max).transform((v) => v || null).nullable().optional();

export const companyFn = createServerFn({ method: "GET" })
  .middleware([requireRole("OWNER", "OFFICE", "ACCOUNTANT")])
  .handler(async () => repo.company());

export const saveCompanyFn = createServerFn({ method: "POST" })
  .middleware([requireRole("OWNER")])
  .validator((d: unknown) =>
    z
      .object({
        name: z.string().trim().min(1).max(200),
        address: opt(500),
        phone: opt(50),
        email: opt(200),
        mc: opt(30),
        dot: opt(30),
        ein: opt(30),
        paymentTerms: opt(100),
        remitNotes: opt(1000),
        invoicePrefix: z.string().trim().max(20),
        nextInvoice: z.coerce.number().int().min(1).max(10_000_000),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    await repo.saveCompany(data);
    return { ok: true };
  });

export const invoiceFn = createServerFn({ method: "GET" })
  .middleware([requireRole("OWNER", "OFFICE", "ACCOUNTANT")])
  .validator((d: unknown) => z.object({ loadId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const inv = await repo.invoice(data.loadId);
    if (!inv) throw new AccessError("Load not found.");
    return inv;
  });

export const issueInvoiceFn = createServerFn({ method: "POST" })
  .middleware([requireRole("OWNER", "OFFICE")])
  .validator((d: unknown) => z.object({ loadId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => ({ number: await repo.issueInvoice(data.loadId) }));

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();

export const billingLoadsFn = createServerFn({ method: "GET" })
  .middleware([requireRole("OWNER", "OFFICE", "ACCOUNTANT")])
  .handler(async () => (await import("./server/payments")).billingLoads());

export const savePaymentFn = createServerFn({ method: "POST" })
  .middleware([requireWriter])
  .validator((d: unknown) =>
    z.object({ id: z.string().uuid(), invoicedOn: day, fundedOn: day, paidOn: day, amountPaid: z.number().finite().nonnegative().nullable(), notes: z.string().max(4000).nullable().optional() }).parse(d),
  )
  .handler(async ({ data }) => (await import("./server/payments")).savePayment(data));
