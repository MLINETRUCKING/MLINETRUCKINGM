import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { sessionQuery } from "@/features/auth/session.query";
import { workspaceQuery } from "@/features/workspace/workspace.query";

/**
 * Every console page. The session is checked on the server (cookie) and the business
 * data is loaded there too, so pages arrive fully rendered.
 */
export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.ensureQueryData(sessionQuery());
    if (!user) throw redirect({ to: "/auth" });
    return { user };
  },
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(workspaceQuery(context.user.id)).catch(() => {
      /* shown by the console as a message; the page still renders */
    });
  },
  component: () => <Outlet />,
});
