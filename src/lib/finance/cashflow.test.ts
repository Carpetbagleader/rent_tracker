import { describe, expect, it } from "vitest";
import { utcDate } from "@/lib/dates";
import { expensesForMonthCents, propertyMonthCashFlow, totalCashFlow } from "./cashflow";
import type { MortgageTerms } from "./mortgage";

describe("expensesForMonthCents", () => {
  it("includes one-off expenses dated in the month", () => {
    const expenses = [
      { amountCents: 250_00, date: utcDate(2025, 3, 31), recurring: false },
      { amountCents: 99_00, date: utcDate(2025, 4, 1), recurring: false },
    ];
    expect(expensesForMonthCents(expenses, "2025-03")).toBe(250_00);
  });

  it("repeats recurring expenses monthly from their start date onward", () => {
    const insurance = [{ amountCents: 120_00, date: utcDate(2025, 1, 31), recurring: true }];
    expect(expensesForMonthCents(insurance, "2024-12")).toBe(0);
    expect(expensesForMonthCents(insurance, "2025-01")).toBe(120_00);
    expect(expensesForMonthCents(insurance, "2025-02")).toBe(120_00); // clamped to Feb 28
    expect(expensesForMonthCents(insurance, "2026-07")).toBe(120_00);
  });
});

describe("propertyMonthCashFlow", () => {
  // Fixed $500k mortgage: $2,908.02/month (hand-checked in mortgage.test.ts).
  const mortgage: MortgageTerms = {
    type: "fixed",
    principalCents: 500_000_00,
    annualRateBps: 500,
    spreadFromPrimeBps: null,
    variablePaymentStyle: null,
    compounding: "semi_annual",
    paymentCents: null,
    amortizationMonths: 300,
    termStart: utcDate(2024, 1, 1),
    termEnd: utcDate(2029, 1, 1),
    paymentFrequency: "monthly",
  };

  it("net = rent received - mortgage - expenses; expected and vacancy reported alongside", () => {
    const result = propertyMonthCashFlow(
      {
        propertyId: "p1",
        leases: [
          {
            id: "L1",
            rentCents: 2400_00,
            dueDay: 1,
            startDate: utcDate(2024, 1, 1),
            endDate: null,
          },
          {
            id: "L2",
            rentCents: 1600_00,
            dueDay: 1,
            startDate: utcDate(2024, 1, 1),
            endDate: null,
          },
        ],
        payments: [
          { leaseId: "L1", period: "2025-03", amountDueCents: 2400_00, amountPaidCents: 2400_00 },
        ],
        mortgages: [mortgage],
        expenses: [
          { amountCents: 400_00, date: utcDate(2025, 1, 15), recurring: true },
          { amountCents: 150_00, date: utcDate(2025, 3, 3), recurring: false },
        ],
        units: [
          {
            marketRentCents: 1550_00,
            vacancies: [{ startDate: utcDate(2025, 3, 22), endDate: null }],
          },
        ],
      },
      "2025-03",
      [],
      utcDate(2025, 3, 31),
    );
    // Hand check: 2400.00 - 2908.02 - (400 + 150) = -1058.02
    expect(result).toEqual({
      propertyId: "p1",
      month: "2025-03",
      expectedRentCents: 4000_00,
      rentReceivedCents: 2400_00,
      rentShortfallCents: 1600_00,
      mortgageCents: 2908_02,
      expensesCents: 550_00,
      moneyOutCents: 3458_02,
      netCents: -1058_02,
      vacancyLossCents: 500_00, // 10 of 31 days of $1,550
    });
  });

  it("adds per-property rows into totals", () => {
    const row = (propertyId: string, net: number) => ({
      propertyId,
      month: "2025-03",
      expectedRentCents: 100,
      rentReceivedCents: 90,
      rentShortfallCents: 10,
      mortgageCents: 50,
      expensesCents: 20,
      moneyOutCents: 70,
      netCents: net,
      vacancyLossCents: 5,
    });
    expect(totalCashFlow([row("a", 20), row("b", -30)], "2025-03")).toEqual({
      month: "2025-03",
      expectedRentCents: 200,
      rentReceivedCents: 180,
      rentShortfallCents: 20,
      mortgageCents: 100,
      expensesCents: 40,
      moneyOutCents: 140,
      netCents: -10,
      vacancyLossCents: 10,
    });
  });
});
