import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";

import { auth } from "./server/auth";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
}

/** Who is signed in (from the session cookie), or null. Runs on the server, also during SSR. */
export const getSessionFn = createServerFn({ method: "GET" }).handler(async (): Promise<SessionUser | null> => {
  const session = await auth().api.getSession({ headers: getRequestHeaders() });
  return session ? { id: session.user.id, email: session.user.email, name: session.user.name } : null;
});
