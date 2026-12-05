# Working on this repo (rebuild)

This branch is the from-scratch rebuild of the M-Line Link Operation console. The old app stays live from `main` until the switch-over in phase 6. Plan: `docs/PLAN.md`. Build phase by phase; don't start a phase without the owner's go-ahead.

## Conventions
- Feature-based: `src/features/<feature>/` with `server/` (server-only, never imported by the browser), `*.functions.ts` (`createServerFn`), `*.middleware.ts`, `schemas.ts` (zod), `components/`.
- Routes in `src/routes/` stay thin. Console pages live under `src/routes/_app/` (session checked on the server). Shared UI in `src/components/ui` (shadcn), layout in `src/components/layout`.
- Server-side first: load data in route loaders through server functions. Never query the database from the browser.
- Roles: OWNER, OFFICE, ACCOUNTANT (read-only), DRIVER (own records only). Check them on the server in every server function with `requireUser` / `requireRole` / `requireWriter` from `features/auth/access.middleware.ts`. Validate every input with zod.
- Prisma: all tables in the `app` schema. Every change through `bun run db:migrate`. Avoid N+1; wrap multi-row writes in `prisma.$transaction`.
- UI: design tokens in `src/styles.css` (soft grey ground, near-white cards, green primary, yellow `highlight`, thin `display` headings, light and dark). shadcn + Tailwind, Impeccable guidance. No background animations.
- Cost ceiling ~$30/month.

## Commands
`bun install`, `bun run dev -- --port 3000`, `bun run build`, `bun run typecheck`, `bun run db:migrate`.
Env: see `.env.example`.
