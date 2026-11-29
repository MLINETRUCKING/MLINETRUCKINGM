# M-Line Link Operation

Trucking dispatch and settlement console: loads, drivers, trucks, settlements, IFTA, invoices and printable documents.

Stack: TanStack Start (React 19, Vite) · Tailwind CSS · Supabase (Postgres + Auth) · deployed on Vercel.

## Local development

```bash
bun install
cp .env.example .env   # then fill in your Supabase values
bun run dev            # http://localhost:8080
```

## Environment variables

| Name | Where it's used |
| --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser Supabase client (baked in at build time) |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Server-side rendering and auth checks |
| `SUPABASE_SERVICE_ROLE_KEY` | Admin server functions (e.g. creating driver logins). Keep secret. |

## Database

Schema lives in `supabase/migrations`. Apply it to a fresh Supabase project with the Supabase CLI (`supabase db push`) or by running the SQL files in order.

## Deploying

Pushes to `main` deploy to production on Vercel. Nitro detects Vercel and builds with its `vercel` preset automatically.

## Rate-con scanning

Automatic reading of scanned rate confirmations is turned off (`RATECON_SCAN_ENABLED` in `src/lib/tms/ratecon.functions.ts`). Rate cons can still be attached to loads.
