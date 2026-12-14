import { describe, expect, it } from "vitest";
import { utcDate } from "@/lib/dates";
import type { MortgageTerms } from "@/lib/finance/mortgage";
import { buildReport, exportMonths, type ReportProperty } from "./report";

// Fixed $500k at 5%: $2,908.02 / month (hand-checked in mortgage.test.ts).
const terms: MortgageTerms = {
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

const house: ReportProperty = {
  id: "p1",
  name: "Elm St",
  units: [
    {
      name: "Main",
      marketRentCents: 1000_00,
      vacancies: [],
      leases: [
        {
          id: "L1",
          tenantName: "Sam",
          rentCents: 1000_00,
          dueDay: 1,
          startDate: utcDate(2026, 1, 1),
          endDate: null,
          rentTrackedFrom: utcDate(2026, 3, 1),
          rentPayments: [
            {
              leaseId: "L1",
              period: "2026-03",
              amountDueCents: 1000_00,
              amountPaidCents: 1000_00,
              paidDate: utcDate(2026, 3, 2),
              method: "etransfer",
              reference: "CA1234",
            },
          ],
        },
      ],
    },
  ],
  mortgages: [{ lender: "TD", terms }],
  expenses: [
    {
      amountCents: 100_00,
      date: utcDate(2026, 1, 15),
      recurring: true,
      category: "insurance",
      description: "Insurance",
      unitName: null,
    },
    {
      amountCents: 50_00,
      date: utcDate(2026, 3, 10),
      recurring: false,
      category: "repairs",
      description: "Tap",
      unitName: "Main",
    },
  ],
};

const today = utcDate(2026, 12, 14);

describe("buildReport, one month", () => {
  const report = buildReport([house], exportMonths({ month: "2026-03" }), [], today);

  it("summary matches a hand calculation", () => {
    expect(report.summary[0]).toMatchObject({
      property: "Elm St",
      expectedRentCents: 1000_00,
      rentReceivedCents: 1000_00,
      notReceivedCents: 0,
      mortgageCents: 2908_02,
      expensesCents: 150_00,
      moneyOutCents: 3058_02,
      netCents: 1000_00 - 3058_02,
      note: null,
    });
    expect(report.total.netCents).toBe(report.summary[0].netCents);
  });

  it("lists the rent with how it was paid", () => {
    expect(report.rent).toEqual([
      expect.objectContaining({
        tenant: "Sam",
        unit: "Main",
        status: "Paid",
        paidCents: 1000_00,
        owingCents: 0,
        method: "e-Transfer",
        reference: "CA1234",
      }),
    ]);
  });

  it("lists each expense on the day it falls, recurring ones included", () => {
    expect(report.expenses.map((e) => [e.date, e.category, e.amountCents])).toEqual([
      [utcDate(2026, 3, 10), "Repairs", 50_00],
      [utcDate(2026, 3, 15), "Insurance", 100_00],
    ]);
  });

  it("mortgage rows add up to the summary and split into interest + principal", () => {
    expect(report.mortgages).toHaveLength(1);
    const m = report.mortgages[0];
    expect(m.paymentCents).toBe(2908_02);
    expect(m.interestCents + m.principalCents).toBe(m.paymentCents);
  });
});

describe("buildReport, a year", () => {
  const report = buildReport([house], exportMonths({ year: 2026 }), [], today);

  it("adds up all 12 months", () => {
    // Jan-Feb assumed paid (before tracking), March paid, April-December unpaid (overdue).
    expect(report.summary[0]).toMatchObject({
      expectedRentCents: 12 * 1000_00,
      rentReceivedCents: 3 * 1000_00,
      notReceivedCents: 9 * 1000_00,
      mortgageCents: 12 * 2908_02,
      expensesCents: 12 * 100_00 + 50_00,
    });
  });

  it("has a row per month of rent, expense and mortgage payment", () => {
    expect(report.rent).toHaveLength(12);
    expect(report.rent.slice(0, 3).map((r) => r.status)).toEqual([
      "Assumed paid",
      "Assumed paid",
      "Paid",
    ]);
    expect(report.rent[11].status).toBe("Overdue"); // due Dec 1, today Dec 14
    expect(report.expenses).toHaveLength(13);
    expect(report.mortgages).toHaveLength(12);
    const sum = report.mortgages.reduce((t, m) => t + m.paymentCents, 0);
    expect(sum).toBe(report.summary[0].mortgageCents);
  });
});

describe("buildReport, a mortgage that can't be calculated", () => {
  it("reports the problem and still exports everything else", () => {
    const variable: MortgageTerms = {
      ...terms,
      type: "variable",
      annualRateBps: null,
      spreadFromPrimeBps: -50,
      variablePaymentStyle: "fixed_payment",
    };
    const report = buildReport(
      [{ ...house, mortgages: [{ lender: "RBC", terms: variable }] }],
      ["2026-03"],
      [], // no prime rate on file
      today,
    );
    expect(report.mortgages).toEqual([]);
    expect(report.problems).toHaveLength(1);
    expect(report.summary[0].mortgageCents).toBe(0);
    expect(report.summary[0].note).toMatch(/Mortgage not included/);
    expect(report.expenses).toHaveLength(2);
  });
});

describe("exportMonths", () => {
  it("one month or the 12 of a year", () => {
    expect(exportMonths({ month: "2026-12" })).toEqual(["2026-12"]);
    expect(exportMonths({ year: 2026 })).toEqual([
      "2026-01",
      "2026-02",
      "2026-03",
      "2026-04",
      "2026-05",
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
  });
});
