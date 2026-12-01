# M-Line Link Operation — Roadmap

Goal: better UI/UX, better functionality, stronger security, more flexibility — and lower cost.
Budget ceiling at peak traffic: **~$30/month** (Vercel Pro $20 + Prisma Postgres $10 if adopted). Everything else stays on free tiers.

## Target stack

| Concern | Choice | Notes |
| --- | --- | --- |
| Framework | TanStack Start (React 19, Vite) | Kept. SSR-first. |
| Hosting | Vercel | Hobby plan is non-commercial only → Pro ($20) for business use. |
| Database | Supabase Postgres → (Phase 4 decision) Prisma Postgres | |
| ORM / migrations | Prisma | Schema + `prisma migrate` are the single source of truth. |
| Auth | Better Auth | Prisma adapter; keeps existing bcrypt passwords. |
| Email | Resend | Configured for transactional + batch; not used yet. |
| AI (optional) | Groq or Google Gemini (AI Studio) | Only if needed, e.g. re-enabling the rate-con scanner. |
| File storage (if needed) | Cloudflare R2 | Rate-con scans currently stored inline in records. |
| Bot protection | Cloudflare Turnstile | Sign-in / sign-up / public forms. |
| Monitoring | Sentry | Errors + performance, client and server. |
| UI | shadcn/ui + Tailwind, Impeccable design guidance | One consistent design system. No background animations. |

## Phases

1. **Lovable → Vercel, everything else as is.** ✅ Done. Live at www.mlinetrucking.company (Vercel project `mline-dispatch`, Vercel-managed Supabase).
2. **Normalize the database with Prisma** *(moved ahead of auth)*. ✅ Built — see "Phase 2 notes".
   - Replace the single `records` (owner_id, kind, row_id, jsonb) table with real tables: organizations/members, employees (drivers), trucks, clients/brokers, loads, load stops, settlements, settlement deductions, expenses, fuel, settings, etc.
   - Prisma schema + `prisma migrate` for every change; data-migration script from `records` into the new tables, verified by row counts and totals.
   - All reads/writes move to server functions (no direct browser → database access).
   - No N+1: load relations with `include`/`select` in one query per screen; list pages paginate.
   - Transactions (`prisma.$transaction`) around multi-row writes (e.g. creating a settlement and its deductions, closing a settlement and marking loads).
3. **Better Auth.** ✅ Built — see "Phase 3 notes".
   - Better Auth tables via Prisma; migrate the 3 existing users, keeping their bcrypt password hashes (custom verify), so nobody resets passwords.
   - Roles: owner / driver (driver sees only own loads) enforced in server functions.
   - Turnstile on sign-in and owner sign-up.
   - Enables true server-side rendering of signed-in pages (cookie sessions); today they render in the browser (`ssr: false`) because the Supabase session lives in browser storage.
4. **Decide: move the database to Prisma Postgres?** Ask before doing it. If yes, migrate and sunset Supabase.
5. **Cloudflare R2 for files** — only if needed (rate-con scans and documents currently live inside records).
6. **Sentry** monitoring (client + server, source maps, release tracking).
7. **Resend** — configure sending + batch email; build the helpers, wire features later.

## Rendering & caching (TanStack Start equivalents of Next.js cache components)

| Next.js | Here |
| --- | --- |
| `"use server"` | `createServerFn` server functions |
| RSC data fetching + SSR | Route `loader` runs on the server; pages render on the server first |
| `"use cache"` / `cacheLife` | TanStack Query/Router `staleTime`/`gcTime`; server-side memo for shared lookups; `Cache-Control` headers for public pages |
| `updateTag` / `revalidateTag` | `queryClient.invalidateQueries` / `router.invalidate()` after mutations |
| Static prerendering | TanStack Start prerender for public pages (sign-in, marketing) |

Per-user, authenticated data is never cached at the CDN.

## Cost notes
- Supabase free tier pauses after 1 week of inactivity.
- Removing the react-three-fiber 3D login backdrop (≈2 MB server bundle) also satisfies "no background animations".

## Phase 2 notes
- 16 tables in the `tms` schema; foreign keys replace name-based links (a load's driver, a settlement's loads, an expense's truck …). Renaming a driver no longer orphans their loads.
- One-time data migration copies `public.records` atomically; legacy tables stay for rollback (deploying the previous version reads them again).
- All data goes through server functions (zod-validated, role-checked). Drivers receive only their own loads and may change only operational fields (status, notes, rate con, reference numbers).
- Invoice/receipt numbers are issued in a transaction under a row lock — never duplicated. Imports/restores are all-or-nothing.
- Live updates: refetch on tab focus + every 30 s (Supabase Realtime removed). Edits apply instantly and save in order per record.
- Removed: 3D sign-in backdrop (three.js, ~2 MB), browser-side data cache in localStorage.
- Known: L-1001 referenced a truck "T-002" that never existed → no truck. Logins reena7975@ and dispatch.mline@ have no business membership (as before).
- Known: Prisma 7 runs relation queries concurrently inside a transaction; `pg` 8 queues them safely but warns (would break on `pg` 9 — keep `pg` on 8.x until Prisma addresses it).

## Phase 3 notes
- Supabase Auth replaced by Better Auth (Prisma adapter, tables in `tms`). The 3 existing logins were copied with their bcrypt hashes — same emails, same passwords.
- HttpOnly cookie sessions (30 days, refreshed daily). Console pages are now **server-rendered with their data** (session checked on the server; React Query state hydrated in the browser).
- Self sign-up is closed once an owner exists (403). Driver logins are created by the owner in one transaction (user + password + membership); resetting a driver's password signs them out everywhere.
- Sign-in is rate-limited per visitor (5/min, stored in the database so it holds across serverless instances).
- Cloudflare Turnstile on sign-in/sign-up: built in, switched on by setting `TURNSTILE_SECRET_KEY` + `VITE_TURNSTILE_SITE_KEY`.
- Supabase client removed from the app. Supabase remains only as the Postgres host (Phase 4 decides on Prisma Postgres). Its old `auth`/`public` tables are untouched.
- App moved to zod 4 (Better Auth requires it).
- No email yet: password reset is done by the owner for drivers. Self-service "forgot password" arrives with Resend (Phase 7).
