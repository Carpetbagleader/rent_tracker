# Rental Tracker

A web app for tracking the family's rental houses: rent coming in, money going out (mortgages
and expenses), which units are vacant, and how much money vacancies cost, per house and in
total.

Built with Next.js 16 (App Router, TypeScript), Prisma 7 + SQLite, Tailwind CSS 4, Zod and
Vitest. Everything runs on your own PC for free: no Docker, no database server, no accounts.

## Run it on Windows

You need **Node.js 20.19 or newer** (`node --version` to check) and **Git**. Nothing else.

Open PowerShell in the folder where you keep code, then:

```powershell
git clone https://github.com/Carpetbagleader/rental-tracker.git
cd rental-tracker
npm install
copy .env.example .env
npx prisma migrate dev
npm run db:seed
npm run dev
```

Then open <http://localhost:3000>.

What each step does:

| Command                  | What it does                                                                  |
| ------------------------ | ----------------------------------------------------------------------------- |
| `npm install`            | Downloads the libraries and generates the database client (`prisma generate`). |
| `copy .env.example .env` | Creates your local settings file (`.env` is never committed to Git).           |
| `npx prisma migrate dev` | Creates the SQLite database file `dev.db` with all the tables.                 |
| `npm run db:seed`        | Fills it with **fake** sample data (3 houses). Skips if data already exists.   |
| `npm run dev`            | Starts the app at http://localhost:3000. Stop it with `Ctrl+C`.                |

Next time, just `cd rental-tracker` and `npm run dev`.

### Starting fresh

`npm run db:reseed` **deletes everything** in the local database and loads the sample data
again. Don't run it once you've entered real data. To back up real data, copy the `dev.db`
file somewhere safe while the app is stopped.

## Useful commands

| Command              | Purpose                                                   |
| -------------------- | --------------------------------------------------------- |
| `npm test`           | Run the unit tests (all the money math is tested).         |
| `npm run test:watch` | Re-run tests as you edit.                                  |
| `npm run typecheck`  | TypeScript type check (`tsc --noEmit`).                    |
| `npm run lint`       | ESLint.                                                    |
| `npm run format`     | Format the code with Prettier.                             |
| `npm run build`      | Production build (also type-checks).                       |
| `npm run db:studio`  | Opens Prisma Studio, a spreadsheet-like view of the data.  |
| `npm run db:migrate` | After changing `prisma/schema.prisma`: create a migration. |

## How it's organised

```
prisma/schema.prisma      the data model
prisma/seed.ts            fake sample data
src/lib/finance/          ALL money math (pure functions + tests)
  mortgage.ts             Canadian mortgage payments, schedules, trigger rate
  vacancy.ts              vacancy loss, prorated by day
  rent.ts                 expected / received / overdue rent
  cashflow.ts             monthly cash flow per property and in total
src/lib/money.ts          parse/format dollars <-> integer cents
src/lib/dates.ts          calendar dates, months, Toronto "today"
src/lib/validation.ts     Zod schemas for every form
src/lib/data/             database queries (scoped to the portfolio)
src/app/                  pages; each folder has page.tsx + actions.ts (Server Actions)
```

Rules the code follows (see `CLAUDE.md`):

- Money is stored as **integer cents**; interest rates as **integer basis points**
  (4.89% = 489). No floating-point dollars anywhere.
- Pages and forms never do money math themselves; they call `src/lib/finance/`.
- Calendar dates are stored as UTC midnight of that day and shown as entered. "Today" is
  today in Toronto (`APP_TIMEZONE`), so the day doesn't flip at 7-8 p.m. Eastern.
- "Enum" columns are plain strings validated by Zod, so the schema moves to Postgres
  unchanged later.

## Mortgage math assumptions

- **Fixed rate:** compounded **semi-annually**, as required for Canadian fixed-rate mortgages.
  The rate per payment is `(1 + rate/2)^(2/n) - 1` for `n` payments a year.
- **Variable rate:** compounding is a per-mortgage setting; the default is **monthly** (most
  Canadian lenders). Check your mortgage contract. The rate is prime + spread on each payment
  date, using the prime history on the "Prime rate" page.
  - _Adjustable payment:_ the payment is recalculated whenever prime changes, re-amortizing the
    balance over the remaining amortization.
  - _Fixed payment:_ the payment stays the same; the interest/principal split and the
    remaining amortization change. The app shows the **trigger rate** (where the payment only
    covers interest) and warns when you're within 0.50% of it or past it.
- **Frequencies:** monthly (12/yr), bi-weekly (26), weekly (52), and accelerated bi-weekly
  (half the monthly payment, 26 times a year, which pays the mortgage off faster).
- **Payments** are rounded to the nearest cent. Interest is calculated per payment period at
  the rate in effect on the payment date (real lenders accrue daily, so a mid-period rate change
  can differ by a few days' interest).
- The **estimated balance** is calculated from the balance at term start. The **statement
  balance** is whatever you type from your lender's statement; a large gap usually means a
  prepayment or a wrong start balance.
- Payments are assumed to continue on the same terms after the renewal date until you edit the
  mortgage.

Hand-checked example (also in `mortgage.test.ts`): $500,000 at 5% fixed, 25 years, monthly =
**$2,908.02**, matching Canadian bank calculators.

## Other assumptions

- **Vacancy loss** = market rent x vacant days / days in that month, per month. A vacancy runs
  from its first vacant day to its last vacant day (inclusive). An ongoing vacancy counts up to
  today, so this month's figure is "loss so far".
- **Rent** counts toward the month it's _for_, not the day it arrived. A lease owes the full
  rent in every month whose due date falls within the lease (no automatic proration).
- **Overdue** means past the due date (not on it) and not fully paid, looking back 6 months.
- **Recurring expenses** repeat monthly on the same day from their start date.

## Coming next

See `PLAN.md`: Bank of Canada prime-rate fetching (Milestone 2), family logins and roles
(Milestone 3), e-Transfer matching (Milestone 4), and deployment to Vercel + Supabase
(Milestone 5).
