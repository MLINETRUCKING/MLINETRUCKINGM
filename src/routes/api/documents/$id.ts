import { createFileRoute } from "@tanstack/react-router";

import type { Role } from "@/features/auth/roles";
import { auth } from "@/features/auth/server/auth";
import { getDocument } from "@/features/compliance/server/repo";

/** Download an uploaded document (signed-in users; drivers only their own). */
export const Route = createFileRoute("/api/documents/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const session = await auth().api.getSession({ headers: request.headers });
        const u = session?.user as { id: string; role?: Role; active?: boolean } | undefined;
        if (!u || u.active === false) return new Response("Sign in first.", { status: 401 });
        const doc = await getDocument(params.id, { id: u.id, role: u.role ?? "DRIVER" });
        if (!doc?.data) return new Response("Not found.", { status: 404 });
        return new Response(doc.data, {
          headers: {
            "content-type": doc.mimeType,
            "content-disposition": `inline; filename="${doc.name.replace(/"/g, "")}"`,
            "cache-control": "private, no-store",
          },
        });
      },
    },
  },
});
