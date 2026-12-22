# GoldMate API

Node.js + Express + TypeScript. Contract: `../../contracts/openapi.yaml`. Rules: `../../AGENTS.md`.

```bash
cp .env.example .env     # fill SUPABASE_URL and SUPABASE_SECRET_KEY (ask the Team Lead, never commit .env)
npm install
npm run dev              # http://localhost:3000/health
npm test                 # vitest
npm run typecheck        # tsc --noEmit
npm run check:rls        # F-01 on the real DEV project: sign-up + user A cannot see user B
npm run seed             # fake demo users, prices and 10 gold records (DEV project only, see below)
```

## Admin and shops (contract 1.7.0)

Apply the two `20261211*` migrations in `../../supabase/migrations/` before running this version.
Admin endpoints (`/admin/shops`, `/admin/settings/{key}`, `/admin/price-ranges`) need a user whose `profiles.role` is `admin`.
The Admin web's browser address must be in `ADMIN_WEB_ORIGINS` (default `http://localhost:5173,http://localhost:8081`; 8081 is the mobile app opened in a browser with `w` in Expo).
The shop, zakat payment and QR endpoints are in the contract but not implemented yet.

## Layout

```
src/app.ts          builds the Express app (no listen, easy to test)
src/server.ts       reads env, connects Supabase, listens
src/config/         env validation (zod)
src/middleware/     requireAuth (Supabase token), requireRole, error handler
src/routes/         HTTP only: parse, call a service, send JSON
src/services/       business logic (auth verifier, vault; prices, zakat next)
src/domain/         PURE formulas with tests: gold.ts, vault.ts (the 8 numbers)
src/db/             Supabase client and queries
tests/              vitest + supertest
```

Add a feature in this order: contract -> domain (with tests) -> service -> route.

Try auth: sign in from the app (or Supabase dashboard), then
`curl -H "Authorization: Bearer <access_token>" http://localhost:3000/me`

## Seed (demo data)

`npm run seed` fills a **development** Supabase project with fake data: 2 users (`demo.user@goldmate.test`,
`demo.admin@goldmate.test`, same password from `SEED_DEMO_PASSWORD`), 30 days of fake prices, 10 gold records for the
demo user, and a DEMO default Spread. Running it again is safe (records are replaced, prices are added only if the table
is empty, an Admin-set Spread is kept). Never run it against a real project. Data builder: `scripts/seed-data.ts`.

## RLS tests (F-01)

`tests/rls.test.ts` runs the real migrations on an in-memory Postgres (PGlite) with a small Supabase stand-in
(`tests/rls/supabase-stub.sql`), so it runs in CI without secrets. `npm run check:rls` repeats the main checks on the
real development project with two temporary users that are deleted at the end.

## Try the Vault with Bruno (F-08, F-13)

Open the folder `bruno/` in Bruno, pick the `local` environment, set `supabaseUrl`, `email` and the secrets
(`publishableKey`, `password`, `otherPassword`), start the API with `npm run dev`, then run the requests in order.
Use a development project only. Hand-calculated check of the 8 numbers: `../../docs/F-13-manual-check.md`.
