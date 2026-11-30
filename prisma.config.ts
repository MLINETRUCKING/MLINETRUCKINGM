import { defineConfig } from "prisma/config";

// Migrations need a direct (non-pooled) connection. On Vercel the Supabase
// integration provides POSTGRES_URL_NON_POOLING; locally set DIRECT_DATABASE_URL.
// `schema=tms` keeps Prisma's own bookkeeping (_prisma_migrations) inside the
// app schema, separate from the legacy tables in `public`.
function withSchema(url: string | undefined, schema: string) {
  if (!url) return "";
  const u = new URL(url);
  u.searchParams.set("schema", schema);
  return u.toString();
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    url: withSchema(process.env.DIRECT_DATABASE_URL ?? process.env.POSTGRES_URL_NON_POOLING, "tms"),
    // Only used by `prisma migrate dev` locally.
    shadowDatabaseUrl: withSchema(process.env.SHADOW_DATABASE_URL, "tms") || undefined,
  },
});
