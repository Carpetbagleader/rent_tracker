// Seed the local database with realistic FAKE data: 3 houses, mixed units, one vacant unit,
// one fixed and one variable mortgage, a late tenant, and a sample prime-rate history.
//
//   npm run db:seed              -> only seeds an empty database
//   npm run db:reseed            -> deletes ALL data first, then seeds (local dev only!)
//
// Dates are relative to today so the dashboard always has something to show.
import "dotenv/config";
import { createPrismaClient, isLocalDatabaseUrl } from "../src/lib/prisma-client";
import {
  addDays,
  addMonthsClamped,
  dueDateInMonth,
  monthKeyOf,
  shiftMonthKey,
  todayInTimeZone,
  utcDate,
} from "../src/lib/dates";
import { mortgageSnapshot, type MortgageTerms } from "../src/lib/finance/mortgage";

// Sample data must never end up in the real (Supabase) database, and --reset must never wipe it.
if (!isLocalDatabaseUrl(process.env.DATABASE_URL)) {
  throw new Error("Refusing to seed: DATABASE_URL is not a local database (localhost).");
}
const db = createPrismaClient();

// Sample Canadian prime rate history (bps). Milestone 2 replaces this with real data from the
// Bank of Canada Valet API; until then it's here so variable mortgages can be calculated.
const PRIME_HISTORY: [string, number][] = [
  ["2022-01-01", 245],
  ["2022-03-03", 270],
  ["2022-04-14", 320],
  ["2022-06-02", 370],
  ["2022-07-14", 470],
  ["2022-09-08", 545],
  ["2022-10-27", 595],
  ["2022-12-08", 645],
  ["2023-01-26", 670],
  ["2023-06-08", 695],
  ["2023-07-13", 720],
  ["2024-06-06", 695],
  ["2024-07-25", 670],
  ["2024-09-05", 645],
  ["2024-10-24", 595],
  ["2024-12-12", 545],
  ["2025-01-30", 520],
  ["2025-03-13", 495],
  ["2025-09-18", 470],
  ["2025-10-30", 445],
];

const primePoints = PRIME_HISTORY.map(([date, bps]) => {
  const [y, m, d] = date.split("-").map(Number);
  return { effectiveDate: utcDate(y, m, d), primeRateBps: bps };
});

/** A fake "statement balance" that matches what the app calculates for that date. */
function statementBalanceCents(terms: MortgageTerms, asOf: Date): number {
  return mortgageSnapshot(terms, primePoints, asOf).estimatedBalanceCents;
}

async function main() {
  const reset = process.argv.includes("--reset");
  const existing = await db.portfolio.count();
  if (existing > 0 && !reset) {
    console.log(
      "Database already has data; not seeding. Use `npm run db:reseed` to wipe it and start over.",
    );
    return;
  }
  if (reset) {
    console.log("--reset: deleting all existing data...");
    // Children first (SQLite cascades too, but being explicit is clearer).
    await db.rentPayment.deleteMany();
    await db.lease.deleteMany();
    await db.vacancyPeriod.deleteMany();
    await db.expense.deleteMany();
    await db.mortgage.deleteMany();
    await db.unit.deleteMany();
    await db.property.deleteMany();
    await db.invite.deleteMany();
    await db.membership.deleteMany();
    await db.user.deleteMany();
    await db.portfolio.deleteMany();
    await db.rateHistory.deleteMany();
    await db.syncRun.deleteMany();
  }

  const today = todayInTimeZone();
  const thisMonth = monthKeyOf(today);

  await db.rateHistory.createMany({
    data: primePoints.map((p) => ({ ...p, source: "seed" })),
  });

  const portfolio = await db.portfolio.create({ data: { name: "Family Portfolio" } });
  await db.user.create({
    data: {
      email: "owner@example.com",
      name: "Family Owner",
      memberships: { create: { portfolioId: portfolio.id, role: "owner" } },
    },
  });

  // ---------- Property 1: duplex with a vacant basement + fixed mortgage ----------
  const maple = await db.property.create({
    data: {
      portfolioId: portfolio.id,
      name: "Maple Ave Duplex",
      address: "123 Maple Ave, Hamilton, ON L8P 1A1",
      notes: "Separate hydro meters. Basement renovated 2023.",
    },
  });
  const mapleUp = await db.unit.create({
    data: { propertyId: maple.id, name: "Upstairs", marketRentCents: 2400_00, status: "occupied" },
  });
  const mapleBasement = await db.unit.create({
    data: { propertyId: maple.id, name: "Basement", marketRentCents: 1550_00, status: "vacant" },
  });
  // Basement has been empty since the middle of last month.
  const lastMonthStart = addMonthsClamped(
    utcDate(today.getUTCFullYear(), today.getUTCMonth() + 1, 1),
    -1,
  );
  await db.vacancyPeriod.create({
    data: { unitId: mapleBasement.id, startDate: addDays(lastMonthStart, 14), endDate: null },
  });
  // 5-year term that renews about 3 months from now, so the renewal reminder shows.
  const mapleTermStart = addMonthsClamped(
    utcDate(today.getUTCFullYear(), today.getUTCMonth() + 1, 1),
    -57,
  );
  const mapleTerms: MortgageTerms = {
    type: "fixed",
    principalCents: 520_000_00,
    annualRateBps: 489,
    spreadFromPrimeBps: null,
    variablePaymentStyle: null,
    compounding: "semi_annual",
    paymentCents: null,
    amortizationMonths: 300,
    termStart: mapleTermStart,
    termEnd: addMonthsClamped(mapleTermStart, 60),
    paymentFrequency: "monthly",
  };
  await db.mortgage.create({
    data: {
      ...mapleTerms,
      propertyId: maple.id,
      lender: "TD Canada Trust",
      currentBalanceCents: statementBalanceCents(mapleTerms, lastMonthStart),
      balanceAsOf: lastMonthStart,
    },
  });

  // ---------- Property 2: whole house + variable (fixed-payment) mortgage ----------
  const birch = await db.property.create({
    data: {
      portfolioId: portfolio.id,
      name: "Birch St House",
      address: "45 Birch St, Oshawa, ON L1H 2B2",
    },
  });
  const birchWhole = await db.unit.create({
    data: {
      propertyId: birch.id,
      name: "Whole house",
      marketRentCents: 2800_00,
      status: "occupied",
    },
  });
  const birchTerms: MortgageTerms = {
    type: "variable",
    principalCents: 450_000_00,
    annualRateBps: null,
    spreadFromPrimeBps: -90,
    variablePaymentStyle: "fixed_payment",
    compounding: "monthly",
    paymentCents: null,
    amortizationMonths: 300,
    termStart: utcDate(2023, 3, 1),
    termEnd: utcDate(2028, 3, 1),
    paymentFrequency: "biweekly",
  };
  await db.mortgage.create({
    data: {
      ...birchTerms,
      propertyId: birch.id,
      lender: "Scotiabank",
      currentBalanceCents: statementBalanceCents(birchTerms, lastMonthStart),
      balanceAsOf: lastMonthStart,
    },
  });

  // ---------- Property 3: triplex, no mortgage, one late tenant ----------
  const cedar = await db.property.create({
    data: {
      portfolioId: portfolio.id,
      name: "Cedar Rd Triplex",
      address: "9 Cedar Rd, Kitchener, ON N2G 3C3",
      notes: "Paid off. Shared laundry in unit C.",
    },
  });
  const cedarA = await db.unit.create({
    data: { propertyId: cedar.id, name: "Unit A", marketRentCents: 1800_00, status: "occupied" },
  });
  const cedarB = await db.unit.create({
    data: { propertyId: cedar.id, name: "Unit B", marketRentCents: 1750_00, status: "occupied" },
  });
  const cedarC = await db.unit.create({
    data: { propertyId: cedar.id, name: "Unit C", marketRentCents: 1650_00, status: "occupied" },
  });
  // Unit A sat empty for 20 days five months ago, before the current tenant moved in.
  const cedarAMoveIn = addDays(addMonthsClamped(lastMonthStart, -4), 20);
  await db.vacancyPeriod.create({
    data: {
      unitId: cedarA.id,
      startDate: addMonthsClamped(lastMonthStart, -4),
      endDate: addDays(cedarAMoveIn, -1),
    },
  });

  // ---------- Leases ----------
  const twoYearsAgo = addMonthsClamped(lastMonthStart, -23);
  const leases = [
    {
      unit: mapleUp,
      tenant: "Priya Sharma",
      email: "priya@example.com",
      rent: 2350_00,
      due: 1,
      start: twoYearsAgo,
    },
    {
      unit: birchWhole,
      tenant: "The Nguyen family",
      email: "nguyen@example.com",
      rent: 2750_00,
      due: 1,
      start: twoYearsAgo,
    },
    {
      unit: cedarA,
      tenant: "Marc Tremblay",
      email: null,
      rent: 1800_00,
      due: 1,
      start: cedarAMoveIn,
    },
    {
      unit: cedarB,
      tenant: "Alex Chen",
      email: "alex@example.com",
      rent: 1700_00,
      due: 1,
      start: twoYearsAgo,
    },
    { unit: cedarC, tenant: "Fatima Ali", email: null, rent: 1600_00, due: 15, start: twoYearsAgo },
  ];
  const leaseIds: Record<string, string> = {};
  for (const l of leases) {
    const lease = await db.lease.create({
      data: {
        unitId: l.unit.id,
        tenantName: l.tenant,
        tenantEmail: l.email,
        tenantPhone: "555-0100",
        rentCents: l.rent,
        dueDay: l.due,
        startDate: l.start,
        endDate: null,
      },
    });
    leaseIds[l.tenant] = lease.id;
  }

  // ---------- Rent payments for the last 8 months + this month (covers the overdue look-back) ----------
  const methods = ["etransfer", "etransfer", "cheque", "cash"] as const;
  for (let back = 8; back >= 0; back--) {
    const period = shiftMonthKey(thisMonth, -back);
    for (const [i, l] of leases.entries()) {
      const due = dueDateInMonth(period, l.due);
      if (due.getTime() < l.start.getTime() && monthKeyOf(l.start) !== period) continue;
      const paidDate = addDays(due, i % 3); // some pay a day or two after the due date
      if (paidDate.getTime() > today.getTime()) continue; // not paid yet

      let paid = l.rent;
      if (l.tenant === "Alex Chen" && back === 1) paid = 1000_00; // partial last month
      if (l.tenant === "Alex Chen" && back === 0) continue; // nothing this month
      await db.rentPayment.create({
        data: {
          leaseId: leaseIds[l.tenant],
          period,
          amountDueCents: l.rent,
          amountPaidCents: paid,
          paidDate,
          method: methods[i % methods.length],
          reference: paid < l.rent ? "Partial; rest promised next week" : null,
        },
      });
    }
  }

  // ---------- Expenses ----------
  const yearStart = utcDate(today.getUTCFullYear(), 1, 15);
  await db.expense.createMany({
    data: [
      {
        propertyId: maple.id,
        category: "tax",
        description: "Property tax instalment",
        amountCents: 385_00,
        date: yearStart,
        recurring: true,
      },
      {
        propertyId: maple.id,
        category: "insurance",
        description: "Landlord insurance",
        amountCents: 135_00,
        date: yearStart,
        recurring: true,
      },
      {
        propertyId: maple.id,
        category: "utilities",
        description: "Water/sewer (basement)",
        amountCents: 85_00,
        date: addDays(yearStart, 5),
        recurring: true,
      },
      {
        propertyId: birch.id,
        category: "tax",
        description: "Property tax instalment",
        amountCents: 410_00,
        date: yearStart,
        recurring: true,
      },
      {
        propertyId: birch.id,
        category: "insurance",
        description: "Landlord insurance",
        amountCents: 142_00,
        date: yearStart,
        recurring: true,
      },
      {
        propertyId: cedar.id,
        category: "tax",
        description: "Property tax instalment",
        amountCents: 520_00,
        date: yearStart,
        recurring: true,
      },
      {
        propertyId: cedar.id,
        category: "insurance",
        description: "Landlord insurance",
        amountCents: 188_00,
        date: yearStart,
        recurring: true,
      },
      {
        propertyId: cedar.id,
        unitId: cedarC.id,
        category: "repairs",
        description: "Replace dryer belt",
        amountCents: 165_00,
        date: addDays(lastMonthStart, 9),
        recurring: false,
      },
      {
        propertyId: maple.id,
        unitId: mapleBasement.id,
        category: "repairs",
        description: "Paint and patch before re-listing",
        amountCents: 640_00,
        date: utcDate(today.getUTCFullYear(), today.getUTCMonth() + 1, 1),
        recurring: false,
      },
    ],
  });

  console.log("Seeded: 3 properties, 6 units (1 vacant), 5 leases, 2 mortgages, prime history.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
