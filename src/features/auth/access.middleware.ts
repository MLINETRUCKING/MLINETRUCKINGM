import { createMiddleware } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";

import { auth } from "./server/auth";
import { ForbiddenError, resolveAccess } from "./server/membership";

/**
 * Server-function middleware. Defined outside `server/` because routes reference it;
 * the `.server()` bodies (and their database access) only ever run on the server.
 */

export class UnauthorizedError extends Error {
  constructor() {
    super("Your session has ended. Please sign in again.");
    this.name = "UnauthorizedError";
  }
}

/** A valid Better Auth session (cookie). Adds `context.user`. */
export const requireSession = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const session = await auth().api.getSession({ headers: getRequestHeaders() });
  if (!session) throw new UnauthorizedError();
  return next({ context: { user: { id: session.user.id, email: session.user.email, name: session.user.name } } });
});

/** Signed in + member of a business. Adds `context.access`. */
export const requireAccess = createMiddleware({ type: "function" })
  .middleware([requireSession])
  .server(async ({ next, context }) => {
    const access = await resolveAccess(context.user.id, context.user.email);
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
