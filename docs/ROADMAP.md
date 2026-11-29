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

1. **Lovable → Vercel, everything else as is.** ✅ Code off Lovable, on GitHub, auto-deploys to Vercel, Vercel Supabase connected.
   Remaining: run the one-time data copy SQL; decide on public access (custom domain or disable Vercel Authentication).
2. **Normalize the database with Prisma** *(moved ahead of auth — see below)*.
   - Replace the single `records` (owner_id, kind, row_id, jsonb) table with real tables: organizations/members, employees (drivers), trucks, clients/brokers, loads, load stops, settlements, settlement deductions, expenses, fuel, settings, etc.
   - Prisma schema + `prisma migrate` for every change; data-migration script from `records` into the new tables, verified by row counts and totals.
   - All reads/writes move to server functions (no direct browser → database access).
   - No N+1: load relations with `include`/`select` in one query per screen; list pages paginate.
   - Transactions (`prisma.$transaction`) around multi-row writes (e.g. creating a settlement and its deductions, closing a settlement and marking loads).
3. **Better Auth.**
   - Better Auth tables via Prisma; migrate the 3 existing users, keeping their bcrypt password hashes (custom verify), so nobody resets passwords.
   - Roles: owner / driver (driver sees only own loads) enforced in server functions.
   - Turnstile on sign-in and owner sign-up.
   - Replace Supabase Realtime (tied to Supabase Auth) — see open decision.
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
