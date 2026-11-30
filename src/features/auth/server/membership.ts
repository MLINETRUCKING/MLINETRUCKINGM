import { createMiddleware } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { db } from "@/lib/db.server";

export type Role = "owner" | "driver";

/** What the signed-in user may do, resolved on the server for every request. */
export interface Access {
  userId: string;
  email: string | null;
  organizationId: string;
  role: Role;
  /** Driver's own employee record (drivers only). */
  employeeId: string | null;
  employeeRef: string | null;
  employeeName: string | null;
}

export class ForbiddenError extends Error {
  constructor(message = "You don't have permission to do that.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

/**
 * Looks up the user's membership. The very first account to sign in on an empty
 * system becomes the owner of a new business (same rule as before the migration).
 */
export async function resolveAccess(userId: string, email: string | null): Promise<Access | null> {
  const prisma = db();
  const member = await prisma.member.findUnique({
    where: { userId },
    include: { employee: { select: { id: true, ref: true, name: true } } },
  });

  if (!member) {
    const bootstrapped = await prisma.$transaction(async (tx) => {
      // Serialize concurrent first sign-ins.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('tms.bootstrap-owner'))`;
      const anyOwner = await tx.member.findFirst({ where: { role: "OWNER" }, select: { userId: true } });
      if (anyOwner) return null;
      const org = await tx.organization.create({
        data: { id: userId, name: "My business", settings: { create: {} } },
      });
      return tx.member.create({
        data: { userId, organizationId: org.id, role: "OWNER", email },
      });
    });
    if (!bootstrapped) return null;
    return {
      userId,
      email,
      organizationId: bootstrapped.organizationId,
      role: "owner",
      employeeId: null,
      employeeRef: null,
      employeeName: null,
    };
  }

  return {
    userId,
    email: member.email ?? email,
    organizationId: member.organizationId,
    role: member.role === "OWNER" ? "owner" : "driver",
    employeeId: member.employee?.id ?? null,
    employeeRef: member.employee?.ref ?? null,
    employeeName: member.employee?.name ?? member.displayName ?? null,
  };
}

/** Server-function middleware: signed in (Supabase token) + member of a business. */
export const requireAccess = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const claims = context.claims as { email?: string };
    const access = await resolveAccess(context.userId, claims.email ?? null);
    if (!access) throw new ForbiddenError("Your login isn't linked to a business yet. Ask the owner to add you.");
    return next({ context: { access } });
  });

/** Same as requireAccess, but the user must be the business owner. */
export const requireOwner = createMiddleware({ type: "function" })
  .middleware([requireAccess])
  .server(async ({ next, context }) => {
    if (context.access.role !== "owner") throw new ForbiddenError("Only the business owner can do that.");
    return next();
  });
