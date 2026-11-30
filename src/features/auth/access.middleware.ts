import { createMiddleware } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { ForbiddenError, resolveAccess } from "./server/membership";

/**
 * Server-function middleware. Defined outside `server/` because routes reference it;
 * the `.server()` bodies (and their database access) only ever run on the server.
 */

/** Signed in (Supabase token) + member of a business. Adds `context.access`. */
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
