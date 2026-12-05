import { defineConfig } from "prisma/config";

// Migrations need a direct (non-pooled) connection: DIRECT_DATABASE_URL locally,
// POSTGRES_URL_NON_POOLING on Vercel. The new app lives in its own `app` schema,
// so it never touches the old console's tables while both exist.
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
    url: withSchema(process.env.DIRECT_DATABASE_URL ?? process.env.POSTGRES_URL_NON_POOLING, "app"),
    shadowDatabaseUrl: withSchema(process.env.SHADOW_DATABASE_URL, "app") || undefined,
  },
});
