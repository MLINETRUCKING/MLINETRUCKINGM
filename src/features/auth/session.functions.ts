import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";

import type { Role } from "./roles";
import { auth } from "./server/auth";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

/** Who is signed in (session cookie), or null. Runs on the server, also during SSR. */
export const getSessionFn = createServerFn({ method: "GET" }).handler(async (): Promise<SessionUser | null> => {
  const session = await auth().api.getSession({ headers: getRequestHeaders() });
  if (!session) return null;
  const u = session.user as typeof session.user & { role?: Role; active?: boolean };
  if (u.active === false) return null;
  return { id: u.id, email: u.email, name: u.name, role: u.role ?? "DRIVER" };
});
