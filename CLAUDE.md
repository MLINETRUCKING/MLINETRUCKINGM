# Working on this repo

Read `docs/ROADMAP.md` for the plan and current phase. Build phase by phase; don't start a phase without the owner's go-ahead.

## Conventions
- **Architecture:** feature-based. Each feature lives in `src/features/<feature>/`:
  - `server/` — server-only code (Prisma repositories, services). Browser code can never import it (enforced at build time by TanStack import protection).
  - `*.functions.ts` (feature root) — `createServerFn` RPC endpoints. Import server modules here and use them **only inside `.handler()`**.
  - `*.middleware.ts` (feature root) — `createMiddleware` definitions; server logic only inside `.server()`.
  - `schemas.ts` (zod 4), `components/`, `hooks/`.
  Routes in `src/routes/` stay thin and compose features. Shared UI in `src/components/ui` (shadcn), shared utilities in `src/lib` (`db.server.ts` is the Prisma client).
- **Rendering:** server-side first. Load data in route `loader`s via server functions; render on the server; hydrate. Use `ssr: false` only when a page truly can't render on the server.
- **Data access:** only through server functions. Never query the database from the browser.
- **Prisma:** schema in `prisma/schema.prisma`, all app tables in the `tms` Postgres schema (legacy `public` tables are untouched and unused). Every change goes through `bun run db:migrate` (creates a migration); production applies them automatically during Vercel **production** builds only (`scripts/migrate-if-production.mjs`). Avoid N+1 (use `include`/`select`, the per-request `Lookups` cache). Wrap multi-row writes in `prisma.$transaction`; inside a transaction run queries sequentially (one connection).
- **Verifying data changes:** `DATABASE_URL=… bun run db:verify <ownerUserId>` against a local copy (never production) checks round-trips, roles, N+1, numbering and rollback.
- **Caching:** set `staleTime` deliberately; invalidate (`invalidateQueries` / `router.invalidate()`) after every mutation. No CDN caching of per-user data.
- **UI:** shadcn/ui components explicitly (`src/components/ui`), Tailwind for styling, one consistent design system following Impeccable guidance. **No background animations.**
- **Security:** validate every server function input with zod; check role (owner/driver) on the server for every read and write.
- **Cost:** stay within free tiers; budget ceiling ~$30/month (Vercel Pro + optional Prisma Postgres).

## Commands
- `bun install` (also generates the Prisma client), `bun run dev` (port 8080), `bun run build`, `bun run lint`
- Typecheck: `bunx tsc --noEmit`
- DB: `bun run db:migrate` (new migration, needs `DIRECT_DATABASE_URL` + `SHADOW_DATABASE_URL`), `bun run db:deploy`, `bun run db:verify`

## Environment
- Runtime: `POSTGRES_PRISMA_URL` (pooled; set by Vercel's Supabase integration) or `DATABASE_URL` locally.
- Migrations: `POSTGRES_URL_NON_POOLING` (Vercel) or `DIRECT_DATABASE_URL` locally.
- Auth (Better Auth): `BETTER_AUTH_SECRET` (required, ≥32 random chars), `BETTER_AUTH_URL` (production: `https://www.mlinetrucking.company`; previews infer it), optional `AUTH_TRUSTED_ORIGINS` (comma-separated extra origins, e.g. for local testing).
- Bot check (optional): `TURNSTILE_SECRET_KEY` (server) + `VITE_TURNSTILE_SITE_KEY` (browser, needed at build time). Set both or neither.

## Auth
- Better Auth lives in `src/features/auth/server/auth.ts`, endpoints at `/api/auth/*`, tables `tms.users|sessions|accounts|verifications|rate_limits`.
- Sessions are HttpOnly cookies, so console routes check the session and load data on the server (`_authenticated/route.tsx`).
- Self sign-up only works while no owner exists. Owners create driver logins (`features/drivers/accounts.functions.ts`).
- Passwords carried over from Supabase are bcrypt and verified as-is; new/changed passwords are scrypt.
