import * as Sentry from "@sentry/react";

/** Browser error monitoring. Off until VITE_SENTRY_DSN is set (free tier). */
export function initSentry() {
  const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
  if (!dsn || typeof window === "undefined") return;
  Sentry.init({ dsn, tracesSampleRate: 0.1, sendDefaultPii: false });
}

export { Sentry };
