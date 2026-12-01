import bcrypt from "bcryptjs";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { captcha } from "better-auth/plugins/captcha";
import { tanstackStartCookies } from "better-auth/tanstack-start";

import { db } from "@/lib/db.server";

/** Production + this deployment's own URLs (previews get their own vercel.app host). */
function trustedOrigins() {
  const origins = new Set<string>(["https://www.mlinetrucking.company", "https://mlinetrucking.company"]);
  for (const host of [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]) {
    if (host) origins.add(`https://${host}`);
  }
  if (process.env.NODE_ENV !== "production") origins.add("http://localhost:8080");
  for (const extra of (process.env.AUTH_TRUSTED_ORIGINS ?? "").split(",")) if (extra.trim()) origins.add(extra.trim());
  return [...origins];
}

/** Bot protection on sign-in / sign-up, active once both Turnstile keys are configured. */
function turnstile() {
  const secretKey = process.env.TURNSTILE_SECRET_KEY;
  if (!secretKey) return [];
  return [captcha({ provider: "cloudflare-turnstile", secretKey, endpoints: ["/sign-in/email", "/sign-up/email"] })];
}

function createAuth() {
  return betterAuth({
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: process.env.BETTER_AUTH_URL,
    trustedOrigins: trustedOrigins(),
    database: prismaAdapter(db(), { provider: "postgresql", transaction: true }),
    advanced: {
      database: { generateId: "uuid" },
      // Vercel sets these from the real client address (clients can't spoof them), so
      // sign-in limits apply per visitor instead of one shared bucket for everyone.
      ipAddress: { ipAddressHeaders: ["x-real-ip", "x-forwarded-for"] },
      useSecureCookies: process.env.NODE_ENV === "production",
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
      password: {
        hash: hashPassword,
        // Logins carried over from Supabase have bcrypt hashes; everything new is scrypt.
        verify: async ({ hash, password }) =>
          hash.startsWith("$2") ? bcrypt.compare(password, hash) : verifyPassword({ hash, password }),
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 days
      updateAge: 60 * 60 * 24, // refresh the expiry at most daily
      // Signed session copy in a cookie: most requests don't need a session lookup.
      cookieCache: { enabled: true, maxAge: 60 * 5 },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 3 },
      },
    },
    hooks: {
      // Self sign-up only creates the very first owner. After that, the owner adds logins.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-up/email") return;
        const owner = await db().member.findFirst({ where: { role: "OWNER" }, select: { userId: true } });
        if (owner) {
          throw new APIError("FORBIDDEN", {
            message: "Sign-up is closed. Ask the business owner to create your login.",
          });
        }
      }),
    },
    plugins: [...turnstile(), tanstackStartCookies()],
  });
}

type Auth = ReturnType<typeof createAuth>;
const globalForAuth = globalThis as unknown as { __auth?: Auth };

/** Better Auth instance (created on first use so imports never touch the database). */
export function auth(): Auth {
  if (!globalForAuth.__auth) globalForAuth.__auth = createAuth();
  return globalForAuth.__auth;
}
