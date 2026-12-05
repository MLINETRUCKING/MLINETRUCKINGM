import { createMiddleware } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";

import { canWrite, type Role } from "./roles";
import { auth } from "./server/auth";

export class AccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AccessError";
  }
}

/** Server functions: a signed-in, active user. Adds `context.user` with role. */
export const requireUser = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const session = await auth().api.getSession({ headers: getRequestHeaders() });
  const u = session?.user as (NonNullable<typeof session>["user"] & { role?: Role; active?: boolean }) | undefined;
  if (!u || u.active === false) throw new AccessError("Your session has ended. Please sign in again.");
  return next({ context: { user: { id: u.id, email: u.email, name: u.name, role: u.role ?? "DRIVER" } } });
});

/** Only the given roles. */
export const requireRole = (...roles: Role[]) =>
  createMiddleware({ type: "function" })
    .middleware([requireUser])
    .server(async ({ next, context }) => {
      if (!roles.includes(context.user.role)) throw new AccessError("You don't have access to that.");
      return next();
    });

/** Any role that may change data (everyone but the accountant). */
export const requireWriter = createMiddleware({ type: "function" })
  .middleware([requireUser])
  .server(async ({ next, context }) => {
    if (!canWrite(context.user.role)) throw new AccessError("Your login is read-only.");
    return next();
  });
