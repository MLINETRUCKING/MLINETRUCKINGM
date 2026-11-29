# Working on this repo

Read `docs/ROADMAP.md` for the plan and current phase. Build phase by phase; don't start a phase without the owner's go-ahead.

## Conventions
- **Architecture:** feature-based. Each feature lives in `src/features/<feature>/` with its own `components/`, `server/` (server functions, Prisma queries), `schemas.ts` (zod), and `hooks/`. Routes in `src/routes/` stay thin and compose features. Shared UI in `src/components/ui` (shadcn), shared utilities in `src/lib`.
- **Rendering:** server-side first. Load data in route `loader`s via server functions; render on the server; hydrate. Use `ssr: false` only when a page truly can't render on the server.
- **Data access:** only through server functions. Never query the database from the browser.
- **Prisma:** every schema change goes through `prisma migrate`. Avoid N+1 (use `include`/`select`, batch lookups). Wrap multi-row writes in `prisma.$transaction`.
- **Caching:** set `staleTime` deliberately; invalidate (`invalidateQueries` / `router.invalidate()`) after every mutation. No CDN caching of per-user data.
- **UI:** shadcn/ui components explicitly (`src/components/ui`), Tailwind for styling, one consistent design system following Impeccable guidance. **No background animations.**
- **Security:** validate every server function input with zod; check role (owner/driver) on the server for every read and write.
- **Cost:** stay within free tiers; budget ceiling ~$30/month (Vercel Pro + optional Prisma Postgres).

## Commands
- `bun install`, `bun run dev` (port 8080), `bun run build`, `bun run lint`
- Typecheck: `bunx tsc --noEmit`
