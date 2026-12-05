import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { captcha } from "better-auth/plugins/captcha";
import { tanstackStartCookies } from "better-auth/tanstack-start";

import { db } from "@/lib/db.server";

function trustedOrigins() {
  const origins = new Set<string>(["https://www.mlinetrucking.company", "https://mlinetrucking.company"]);
  for (const host of [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]) {
    if (host) origins.add(`https://${host}`);
  }
  if (process.env.NODE_ENV !== "production") {
    origins.add("http://localhost:3000");
    origins.add("http://localhost:8080");
  }
  for (const extra of (process.env.AUTH_TRUSTED_ORIGINS ?? "").split(",")) if (extra.trim()) origins.add(extra.trim());
  return [...origins];
}

/** Bot protection, active once TURNSTILE_SECRET_KEY is set. */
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
      ipAddress: { ipAddressHeaders: ["x-real-ip", "x-forwarded-for"] },
      useSecureCookies: process.env.NODE_ENV === "production",
    },
    user: {
      additionalFields: {
        // Never settable from the browser: the owner assigns roles on the server.
        role: { type: "string", required: false, defaultValue: "DRIVER", input: false },
        active: { type: "boolean", required: false, defaultValue: true, input: false },
      },
    },
    emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128, autoSignIn: true },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: true, maxAge: 60 * 5 },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      modelName: "rateLimit",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 3 },
      },
    },
    hooks: {
      // Self sign-up only creates the very first account, which becomes the owner.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-up/email") return;
        if ((await db().user.count()) > 0) {
          throw new APIError("FORBIDDEN", { message: "Sign-up is closed. Ask the owner to create your login." });
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: { ...user, role: (await db().user.count()) === 0 ? "OWNER" : "DRIVER" },
          }),
        },
      },
    },
    plugins: [...turnstile(), tanstackStartCookies()],
  });
}

type Auth = ReturnType<typeof createAuth>;
const g = globalThis as unknown as { __auth?: Auth };

/** Created on first use so imports never touch the database. */
export function auth(): Auth {
  if (!g.__auth) g.__auth = createAuth();
  return g.__auth;
}
