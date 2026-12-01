import { createAuthClient } from "better-auth/react";

/** Browser-side Better Auth client (talks to /api/auth on the same origin). */
export const authClient = createAuthClient();

/** Public Turnstile site key; when unset, the sign-in page shows no captcha. */
export const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
