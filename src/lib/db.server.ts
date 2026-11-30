import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/generated/prisma/client";

/**
 * Prisma client for server code only.
 *
 * On Vercel the Supabase integration provides POSTGRES_PRISMA_URL (pooled through
 * Supavisor in transaction mode — the right choice for serverless functions).
 * Locally, set DATABASE_URL.
 */
function connectionString() {
  const raw = process.env.DATABASE_URL ?? process.env.POSTGRES_PRISMA_URL;
  if (!raw) {
    throw new Error("Database is not configured: set DATABASE_URL or POSTGRES_PRISMA_URL.");
  }
  const url = new URL(raw);
  // Prisma-specific flags that the `pg` driver doesn't understand.
  url.searchParams.delete("pgbouncer");
  url.searchParams.delete("connection_limit");
  url.searchParams.delete("supa");
  // Supabase requires TLS. libpq semantics: encrypt without pinning Supabase's CA.
  if (url.searchParams.has("sslmode")) url.searchParams.set("uselibpqcompat", "true");
  return url.toString();
}

function createClient() {
  const adapter = new PrismaPg({
    connectionString: connectionString(),
    // Serverless: keep each function instance's footprint small; the pooler multiplexes.
    max: 3,
    idleTimeoutMillis: 10_000,
  });
  // PRISMA_LOG_QUERIES=1 prints every SQL query (debugging N+1 issues locally).
  return new PrismaClient({ adapter, log: process.env.PRISMA_LOG_QUERIES ? ["query"] : [] });
}

const globalForPrisma = globalThis as unknown as { __prisma?: PrismaClient };

/** Lazily created so importing this module never opens a connection by itself. */
export function db(): PrismaClient {
  if (!globalForPrisma.__prisma) globalForPrisma.__prisma = createClient();
  return globalForPrisma.__prisma;
}

export type Db = PrismaClient;
export type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];
