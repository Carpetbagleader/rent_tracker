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
git clone https://github.com/Carpetbagleader/rent_tracker.git
cd rent_tracker
npm install
copy .env.example .env
npm run db:start
npx prisma migrate deploy
npm run db:seed
npm run dev
```

Then open <http://localhost:3000>. Locally you're signed in automatically as a test owner
(`DEV_LOGIN_EMAIL` in `.env`); this only works on your own computer.

What each step does:

| Command                     | What it does                                                                   |
| --------------------------- | ------------------------------------------------------------------------------ |
| `npm install`               | Downloads the libraries and generates the database client (`prisma generate`). |
| `copy .env.example .env`    | Creates your local settings file (`.env` is never committed to Git).           |
| `npm run db:start`          | Starts a local Postgres database (Prisma's `prisma dev`; no Docker needed).    |
| `npx prisma migrate deploy` | Creates all the tables in that local database.                                 |
| `npm run db:seed`           | Fills it with **fake** sample data (3 houses). Skips if data already exists.   |
| `npm run dev`               | Starts the app at http://localhost:3000. Stop it with `Ctrl+C`.                |

Next time, just `cd rent_tracker` and `npm run dev`.

### Starting fresh

`npm run db:reseed` **deletes everything** in the local database and loads the sample data
again. Don't run it once you've entered real data. To back up real data, copy the `dev.db`
file somewhere safe while the app is stopped.

## Useful commands

| Command              | Purpose                                                    |
| -------------------- | ---------------------------------------------------------- |
| `npm test`           | Run the unit tests (all the money math is tested).         |
| `npm run test:watch` | Re-run tests as you edit.                                  |
| `npm run typecheck`  | TypeScript type check (`tsc --noEmit`).                    |
| `npm run lint`       | ESLint.                                                    |
| `npm run format`     | Format the code with Prettier.                             |
| `npm run build`      | Production build (also type-checks).                       |
| `npm run db:studio`  | Opens Prisma Studio, a spreadsheet-like view of the data.  |
| `npm run db:migrate` | After changing `prisma/schema.prisma`: create a migration. |

## The live site

- **Address:** https://rent-tracker-ashen.vercel.app (hosted free on Vercel; database and
  sign-in on Supabase's free plan).
- **Updates:** every push to `main` on GitHub redeploys automatically. Database changes
  (migrations) are applied during the deploy.
- **Settings** live in Vercel (Project, Settings, Environment Variables), never in Git:
  the Supabase values (added by the Vercel integration) and `OWNER_EMAILS`.
- **Sign-in:** Google only. The owner's Gmail (`OWNER_EMAILS`) becomes owner on first sign-in;
  everyone else needs an invite from the Members page.
- **Security:** every table has row level security turned on with no policies, so Supabase's
  public REST API can't read anything; only the app's server reaches the data.
- **Free plan note:** Supabase pauses a free project after about a week without use. Un-pause
  it from the Supabase dashboard; no data is lost.

## How it's organised

```
prisma/schema.prisma      the data model
prisma/seed.ts            fake sample data
src/lib/finance/          ALL money math (pure functions + tests)
  mortgage.ts             Canadian mortgage payments, schedules, trigger rate
  vacancy.ts              vacancy loss, prorated by day
  rent.ts                 expected / received / overdue rent
  cashflow.ts             monthly cash flow per property and in total
  renewal.ts              renewal reminders (term ends within 120 days)
src/lib/rates/            prime rate from the Bank of Canada
  bank-of-canada.ts       Valet API client (series V80691311)
  sync-plan.ts            pure merge/throttle rules (tested)
  sync.ts                 applies a sync to the database, logs it in SyncRun
src/lib/money.ts          parse/format dollars <-> integer cents
src/lib/dates.ts          calendar dates, months, Toronto "today"
src/lib/validation.ts     Zod schemas for every form
src/lib/data/             database queries (scoped to the portfolio)
src/app/                  pages; each folder has page.tsx + actions.ts (Server Actions)
src/app/properties/[id]/  one property's page: every part of it, editable in place
src/components/           shared UI (forms kit, rent row, mortgage details)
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

## Prime rate from the Bank of Canada

- Source: the Bank of Canada **Valet API** (public, no key), series **`V80691311`** "Prime
  rate". Verified by querying the API on 2026-12-14: it's the current weekly series
  (`V121796` returns the same data; `V122495` is a monthly series that stopped in 2019).
- **When it runs:** automatically whenever the app is opened (dashboard, Mortgages or Prime
  rate page), at most once every **12 hours** (or once an hour after a failure, so a down API
  isn't hammered). There are no logins yet; when Milestone 3 adds them, the same call runs at
  sign-in. The **Refresh now** button on the Prime rate page runs it on demand. Every attempt
  is logged in the `SyncRun` table and the last result is shown on that page.
- **What it stores:** only the dates where prime changed, from 30 days before your oldest
  variable mortgage (at least 2 years back). Sample (seed) rows in that range are replaced;
  older sample rows stay. Variable mortgage figures recalculate from the history on every page
  load, so a new rate shows up everywhere right away.
- **Manual entries win:** a rate you enter by hand is never overwritten. The Bank's data is
  weekly (Wednesdays), so a change appears up to a week after the real date; if your lender's
  exact change date matters, enter it manually.
- If the Bank can't be reached, the app keeps working with the rates it already has and shows
  the error on the Prime rate page.

## Renewal reminders

Mortgages whose term ends within **120 days** (or has already ended) show a "Renews in N days"
badge on the Mortgages page and a list on the dashboard.

## A property's page

Tap a property's name (or **Open / edit**) on the Properties tab or the dashboard. Units and
leases live here (there are no separate Units or Leases tabs; old links redirect to Properties).
A row of jump links at the top scrolls to each part. The page has these cards, each editable in
place (forms stay folded until you tap Edit or Add; Edit/Delete buttons sit at the bottom of
each card):

- **Details**, and **the month's numbers** (with month arrows).
- **One card per unit:** one summary box (status, tenant and contact, rent and due day, this
  month's rent status, lease dates, with Edit lease / Delete lease), then rent for the month
  (Mark rent received / Undo), lease history, and the unit's buttons (Edit unit, Add another
  lease, Mark vacant/occupied, Delete).
- **Add a unit**, **Mortgages**, **Expenses**, and **Delete property**.

Viewers see the page without any edit buttons. The Properties tab shows each house's rent per
month: the rent of its current leases, or its asking rent when no unit is rented, its lender,
and **Costs this month** (mortgage + expenses, the same numbers as the dashboard).

**Rent is typed once.** A unit's rent is its asking rent while empty. Adding or editing a lease
(prefilled with the unit's rent) sets the unit's rent to the lease's, and a rented unit's Edit
form doesn't ask for rent. Adding a lease that has already started to a vacant unit marks it
occupied from the move-in day automatically. Vacancy loss uses the unit's current rent.

## Tenants

The **Tenants** tab shows this month's rent for every tenant, grouped by property: who has paid
(and how), who is due, and who is overdue (listed first). Mark rent received or Undo right there.
The top line shows the month's total received vs expected. Old `/rent` links open this tab.

**Unit status with a date.** Edit a unit to set Occupied / Vacant and the **As of** date:

- Vacant as of a date: the vacancy (and vacancy loss) starts that day. On a vacant unit the date
  is "vacant since", so you can correct it.
- Occupied as of a date: that's the move-in day; the last vacant day is the day before (moving in
  on the first vacant day removes the vacancy).
- Dates in the future, or overlapping an earlier vacancy, are refused with a message.
- "Mark vacant/occupied today" is the one-tap shortcut for today.

## Excel export

**Download Excel** on the dashboard (all properties) or on a property's page (that property)
gives the month shown, or its whole year, as an `.xlsx` file with four sheets:

- **Summary:** per property, the same numbers as the dashboard (plus a total row).
- **Rent:** every tenant's rent for each month: due, paid, owing, status, date, method,
  reference.
- **Expenses:** each expense on the day it falls (monthly ones repeat every month).
- **Mortgages:** each payment in the period, split into interest and principal, with the
  balance after it.

It's served by `src/app/export/route.ts` (`/export?month=YYYY-MM` or `?year=YYYY`, optional
`&property=<id>`). The rows are built by `src/lib/export/report.ts` (pure, tested) from the same
finance functions as the app, then written by `src/lib/export/xlsx.ts`.

## Other assumptions

- **Vacancy loss** = market rent x vacant days / days in that month, per month. A vacancy runs
  from its first vacant day to its last vacant day (inclusive). An ongoing vacancy counts up to
  today, so this month's figure is "loss so far".
- **Rent** counts toward the month it's _for_, not the day it arrived. A lease owes the full
  rent in every month whose due date falls within the lease (no automatic proration).
- **Rent tracked from** (on each lease): rent due before this date counts as paid ("Assumed
  paid"), so adding a lease that started long ago doesn't flag every past month as unpaid. A
  blank date means the 1st of the current month; existing leases got the 1st of the month they
  were added. A payment recorded for an earlier month still counts as recorded.
- **Overdue** means past the due date (not on it) and not fully paid, looking back 6 months.
- **Recurring expenses** repeat monthly on the same day from their start date.

## Coming next

See `PLAN.md`. Done: family logins and roles, deployment to Vercel + Supabase. Next: e-Transfer
matching from Interac emails.
