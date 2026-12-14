# Rental Tracker — Claude Code Kickoff Prompt

> **How to use:** Open a terminal in your code folder, start Claude Code, and paste everything below the line.

---

You're building **Rental Tracker**, a full-stack web app for my family to track our rental houses: rent coming in, money going out (mortgage and expenses), which units are vacant, and how much money we lose to vacancies, per house and in total.

## Setup

1. In the current directory (my code folder), create a new folder `rental-tracker`, `cd` into it, and run `git init`.
2. Save this entire prompt as `PLAN.md` in the repo root and commit it first (`docs: add project plan`).
3. Create a `CLAUDE.md` with the key rules from this file (stack, money rules, verify loop, stop rule) so they persist across sessions.

## Stack

- **Next.js** (latest stable, App Router, TypeScript strict mode)
- **SQLite** database via **Prisma** (just a file in the project, so nothing extra to install). **No Docker.** I only have Node, React and TypeScript set up, so don't require any other installs.
- **Tailwind CSS** for UI
- **Zod** for input validation
- **Vitest** for unit tests
- Must run fully on my PC for free with just `npm install` and `npm run dev`. Hosting comes later (likely Vercel + Supabase Postgres), so:
  - keep the config env-based (`DATABASE_URL` in `.env`, with `.env.example` committed and `.env` and the `.db` file gitignored)
  - keep the schema Postgres-friendly so switching later is easy. Prisma doesn't support enums on SQLite, so use string fields with the allowed values defined once as TypeScript constants and validated with Zod.

## Core rules

- **Money is stored as integer cents.** Never use floats for money. Interest rates are stored as decimals in basis points or `Decimal`; pick one and be consistent.
- All business math (mortgage payments, cash flow, vacancy loss) lives in pure functions in `src/lib/finance/` with unit tests. UI and API code never does its own math.
- Dates are stored in UTC, and dates shown in the UI use the `America/Toronto` timezone.
- No real bank credentials or banking passwords are ever stored or requested.

## Data model (first draft; refine it, but explain any changes)

- **Portfolio**: a family's group of properties (so multiple users can share one portfolio later)
- **User**: belongs to a portfolio with a role (`owner`, `editor`, `viewer`). Auth comes in a later milestone, but design for it now.
- **Property**: name, address, notes
- **Unit**: belongs to a property; name (e.g. "Basement", "Upstairs", "Whole house"); `marketRentCents`; status `occupied` | `vacant`
- **Lease**: unit, tenant name/contact, `rentCents`, due day of month, start and end dates
- **RentPayment**: lease, period (month), `amountDueCents`, `amountPaidCents`, date paid, method (`etransfer`, `cash`, `cheque`, `other`), reference/note
- **Mortgage**: property, lender, principal, current balance, `type` (`fixed` | `variable`), annual rate (for fixed), `spreadFromPrime` (for variable, e.g. prime − 0.5%), `variablePaymentStyle` (`fixed_payment` | `adjustable_payment`), amortization months, term start and end (renewal date), payment frequency (`monthly` | `biweekly` | `accelerated_biweekly` | `weekly`)
- **RateHistory**: date and prime rate, so payment changes can be traced back to rate changes
- **Expense**: property (optional unit), category (tax, insurance, repairs, utilities, condo fees, other), `amountCents`, date, recurring flag
- **VacancyPeriod**: unit, start date, end date (nullable while still vacant)

## Finance logic (must be unit-tested)

- **Canadian mortgage math:** fixed-rate mortgages in Canada compound **semi-annually**, not monthly. Convert the annual rate to an effective periodic rate correctly for each payment frequency. Variable-rate compounding varies by lender, so make it a setting with a sensible default and document the choice.
- **Variable mortgages:** effective rate = prime + spread.
  - `adjustable_payment`: the payment is recalculated when prime changes.
  - `fixed_payment`: the payment stays the same; show how the interest/principal split and the remaining amortization change. Flag it clearly if the payment no longer covers the interest (trigger rate).
- **Vacancy loss:** for each vacant unit, `marketRentCents` × the vacant days in the period, prorated by day. Report it per unit, per property, and in total.
- **Cash flow** per property per month = rent received − mortgage payments − expenses. Also show expected rent (from active leases) vs. received rent, so late or missing rent stands out.

## Milestones

### Milestone 1: Foundation and core tracking (**stop after this one**)

1. Scaffold the project with Prisma + SQLite, Tailwind, Vitest, and ESLint/Prettier.
2. Prisma schema plus the first migration, and a seed script with realistic fake data (3 houses, mixed units, one vacant unit, one fixed and one variable mortgage).
3. `src/lib/finance/`: mortgage payment calculation (fixed and variable, all frequencies), vacancy loss, and monthly cash flow, **with thorough unit tests**, including edge cases (0% rate, mid-month vacancy, leap year, trigger rate).
4. Basic CRUD pages: Properties, Units (toggle vacant/occupied), Mortgages (fixed/variable form that shows only the relevant fields), Expenses, Rent payments ("Mark rent received" button).
5. Dashboard page: totals for rent in, money out, net cash flow, and vacancy loss this month; a per-property breakdown table; and a list of overdue rent.
6. A README with exact setup steps for running it on Windows.

### Milestone 2: Automatic rate tracking

- Fetch the prime rate from the **Bank of Canada Valet API** (public, no key). **Verify the correct series ID by actually querying the API** before relying on it; don't guess.
- Store it in `RateHistory` with a manual "Refresh rates" button and a scheduled job design (cron-ready), recalculating variable mortgages when prime changes.
- Renewal reminders for mortgages within 120 days of term end.

### Milestone 3: Family accounts

- Auth with email login, portfolio sharing, roles enforced on every server action and API route, and a mobile-friendly layout (installable PWA so it can go on a phone's home screen).

### Milestone 4: E-transfer checking (research and design first)

- Interac e-Transfer deposits usually generate notification emails. Design an **opt-in** Gmail/Outlook integration (OAuth, read-only scope, filtered to Interac notification emails only) that parses the amount, sender, and date, then **suggests** a match to a lease's rent payment for a human to confirm. Never auto-confirm.
- Also support CSV import of bank statements as a no-integration fallback.
- Write the design doc first and get my approval before building this.

### Milestone 5: Deploy

- Vercel + Supabase (free tiers): switch Prisma from SQLite to Postgres, migrate the data, set up production env, and backups.

## Verify loop: do this after EVERY step

1. `npx tsc --noEmit`: zero type errors
2. `npm run lint`: zero errors
3. `npm test`: all tests pass; add tests for any new logic
4. `npm run build`: succeeds
5. For UI steps: run the dev server and confirm the page actually loads and the action works (curl the route or exercise it), not just that it compiles.
6. Re-read your own diff (`git diff`) looking for bugs, float money math, missing validation, and anything hard-coded that should be config.
7. Hand-check at least one finance result against an independent calculation (e.g. work a mortgage payment out by hand in a comment or test and confirm it matches).
8. Only then commit, with a clear conventional-commit message (`feat:`, `fix:`, `test:`, `docs:`). One step = one or more small commits.

If a check fails, fix it before moving on. Don't skip, disable, or weaken a test to make it pass.

## Stop rule and report

You can't see my plan's usage meter, so use this checkpoint instead: **stop when Milestone 1 is complete** (or earlier if you hit a blocker you can't solve without me). Don't start Milestone 2.

When you stop, give me a report with:

- ✅ What's done, and how you verified each part
- ⚠️ Anything shaky, skipped, or assumed (and why)
- 🧮 The mortgage math assumptions you made (compounding etc.), in plain English
- ▶️ Exact commands to run the app on my PC
- 📋 The proposed next step, waiting for my go-ahead

Ask me before doing anything destructive (deleting files outside the repo, force-pushing, dropping a database with real data). I'm learning, so when you make a non-obvious decision, explain it in one or two sentences in the report.
