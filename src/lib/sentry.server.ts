import * as Sentry from "@sentry/node";

let ready = false;

/** Server-side error reporting; active once SENTRY_DSN (or VITE_SENTRY_DSN) is set. */
export function captureServerError(error: unknown) {
  const dsn = process.env.SENTRY_DSN ?? process.env.VITE_SENTRY_DSN;
  if (!dsn) return;
  if (!ready) {
    Sentry.init({ dsn, tracesSampleRate: 0.1, sendDefaultPii: false, environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV });
    ready = true;
  }
  Sentry.captureException(error);
}
