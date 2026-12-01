import { createFileRoute } from "@tanstack/react-router";

import { auth } from "@/features/auth/server/auth";

/** Better Auth endpoints: /api/auth/sign-in/email, /api/auth/sign-out, /api/auth/get-session … */
export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => auth().handler(request),
      POST: ({ request }) => auth().handler(request),
    },
  },
});
