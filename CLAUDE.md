# Rental Tracker — rules for every session

Full plan: `PLAN.md`. Next.js-specific notes: @AGENTS.md (this Next.js version is newer than
most training data; read `node_modules/next/dist/docs/` before using an unfamiliar API).

## Stack

- Next.js 16 (App Router, TypeScript strict, `cacheComponents` on), Tailwind CSS 4, Zod, Vitest.
- Prisma 7 + Postgres via the `pg` driver adapter. Local dev uses `prisma dev` (Prisma's local
  Postgres, no Docker; `npm run dev` starts it). Production: Supabase Postgres on Vercel.
  `npm install` + `npm run dev` must be enough on Windows.
- Auth: Supabase Auth, Google sign-in only. Every page and Server Action checks access via
  `src/lib/data/portfolio.ts` (`requireAccess` / `getEditablePortfolioId`); `src/proxy.ts` is
  only the first gate. Local-only test login: `DEV_LOGIN_EMAIL` (dev server + local DB only).
- Config is env-based (`DATABASE_URL`, `APP_TIMEZONE` in `.env`; `.env.example` is committed).
- Schema must stay Postgres-friendly (Milestone 5 moves to Supabase Postgres): no SQLite-only
  features. "Enum" columns are plain strings; the allowed values live once in
  `src/lib/constants.ts` and are validated with Zod.

## Database changes

- `prisma migrate dev` refuses to run non-interactively here. Create a migration with
  `npx prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --script`
  into a new `prisma/migrations/<timestamp>_<name>/migration.sql`, then `npx prisma migrate deploy`.
- Every new table needs `ALTER TABLE "Name" ENABLE ROW LEVEL SECURITY;` in its migration
  (Supabase's public REST API would otherwise expose it). `schema-security.test.ts` enforces it.
- Vercel runs `prisma migrate deploy` on every build (`vercel-build`), against the live database.
- The seed script only runs against localhost; never point it at Supabase.

## Money and dates

- Money is **integer cents** everywhere (`*Cents` fields). Never use floats for money.
- Interest rates are **integer basis points** (`*Bps`, 1% = 100 bps). Spreads can be negative.
- All business math lives in pure functions in `src/lib/finance/` with unit tests.
  UI, server actions and pages never do their own math; they call these functions.
- Dates are stored in UTC. Calendar dates (lease start, due day, expense date) are stored as
  UTC midnight of that calendar day. The UI shows dates in `America/Toronto`
  (`src/lib/dates.ts`).
- Never store or ask for real bank credentials or banking passwords.

## Data access with cacheComponents

- Server components that read the DB must call `await connection()` before querying (done in
  `src/lib/data/*`), and must render inside a `<Suspense>` boundary.
- Mutations are Server Actions in `src/app/**/actions.ts`, validated with Zod schemas in
  `src/lib/validation.ts`, followed by `revalidatePath`.

## Verify loop (after EVERY step)

1. `npx tsc --noEmit` — zero errors
2. `npm run lint` — zero errors
3. `npm test` — all pass; new logic gets new tests
4. `npm run build` — succeeds
5. UI steps: run the dev server and actually load/exercise the page (curl or browser)
6. Re-read `git diff` for bugs, float money math, missing validation, hard-coded config
7. Hand-check at least one finance result against an independent calculation
8. Commit with conventional commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`)

Never skip, disable or weaken a test to make it pass.

## Stop rule

Stop at the end of the current milestone (or at a blocker) and report: done + how verified,
shaky/assumed, mortgage math assumptions, exact run commands, proposed next step.
Ask before anything destructive (deleting outside the repo, force-push, dropping real data).
