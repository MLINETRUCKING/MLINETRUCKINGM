import { createFileRoute } from "@tanstack/react-router";

import { sendReminders } from "@/features/compliance/server/reminders";

/** Called daily by Vercel Cron (see vercel.json) with `Authorization: Bearer $CRON_SECRET`. */
export const Route = createFileRoute("/api/cron/reminders")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const secret = process.env.CRON_SECRET;
        if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
        const result = await sendReminders();
        return Response.json(result);
      },
    },
  },
});
