import { describe, expect, it } from "vitest";
import { utcDate } from "@/lib/dates";
import {
  annualRateOn,
  balanceGapCents,
  buildSchedule,
  mortgageSnapshot,
  nominalAnnualRateBps,
  paymentDate,
  paymentsBetweenCents,
  periodicRate,
  primeRateOn,
  regularPaymentCents,
  remainingAmortizationMonths,
  triggerRateBps,
  type MortgageTerms,
  type PrimeRatePoint,
} from "./mortgage";

// HAND CHECK (independent of this code, using the effective-annual-rate method):
//   $500,000 at 5% compounded semi-annually, 25 years, monthly payments.
//   Effective annual rate = 1.025^2 - 1 = 5.0625%
//   Monthly rate i = 1.050625^(1/12) - 1 = 0.00412391547
//   P = 500000 * i / (1 - (1 + i)^-300) = 2908.0249  ->  $2,908.02
//   This matches the published result of Canadian bank mortgage calculators.
//   First month interest = 500000 * i = 2061.9577 -> $2,061.96; principal = $846.06.

const fixed500k: MortgageTerms = {
  type: "fixed",
  principalCents: 500_000_00,
  annualRateBps: 500,
  spreadFromPrimeBps: null,
  variablePaymentStyle: null,
  compounding: "semi_annual",
  paymentCents: null,
  amortizationMonths: 300,
  termStart: utcDate(2024, 1, 15),
  termEnd: utcDate(2029, 1, 15),
  paymentFrequency: "monthly",
};

const primeHistory: PrimeRatePoint[] = [
  { effectiveDate: utcDate(2023, 7, 13), primeRateBps: 720 },
  { effectiveDate: utcDate(2024, 6, 6), primeRateBps: 695 },
  { effectiveDate: utcDate(2024, 7, 25), primeRateBps: 670 },
];

describe("periodicRate", () => {
  it("converts 5% semi-annual to the monthly rate", () => {
    expect(periodicRate(500, "semi_annual", "monthly")).toBeCloseTo(0.0041239154651, 12);
  });

  it("is simply j/12 for monthly compounding with monthly payments", () => {
    expect(periodicRate(545, "monthly", "monthly")).toBeCloseTo(0.0545 / 12, 14);
  });

  it("is 0 at a 0% rate", () => {
    expect(periodicRate(0, "semi_annual", "weekly")).toBe(0);
  });

  it("rejects negative rates", () => {
    expect(() => periodicRate(-1, "monthly", "monthly")).toThrow();
  });

  it("round-trips through nominalAnnualRateBps", () => {
    const i = periodicRate(489, "semi_annual", "biweekly");
    expect(nominalAnnualRateBps(i, "semi_annual", "biweekly")).toBeCloseTo(489, 8);
  });
});

describe("regularPaymentCents (fixed, semi-annual compounding)", () => {
  // Expected values computed independently: see the hand check at the top of this file.
  it("monthly: $2,908.02", () => {
    expect(regularPaymentCents(500_000_00, 500, "semi_annual", "monthly", 300)).toBe(2908_02);
  });

  it("bi-weekly: $1,340.68", () => {
    expect(regularPaymentCents(500_000_00, 500, "semi_annual", "biweekly", 300)).toBe(1340_68);
  });

  it("weekly: $670.02", () => {
    expect(regularPaymentCents(500_000_00, 500, "semi_annual", "weekly", 300)).toBe(670_02);
  });

  it("accelerated bi-weekly is half the monthly payment: $1,454.01", () => {
    expect(regularPaymentCents(500_000_00, 500, "semi_annual", "accelerated_biweekly", 300)).toBe(
      1454_01,
    );
  });

  it("0% rate divides the balance evenly", () => {
    expect(regularPaymentCents(300_000_00, 0, "semi_annual", "monthly", 300)).toBe(1000_00);
  });

  it("0% with a fractional number of bi-weekly periods (13 months = 28.17 payments)", () => {
    // 10000 / (13 * 26 / 12) = 355.0296
    expect(regularPaymentCents(10_000_00, 0, "semi_annual", "biweekly", 13)).toBe(355_03);
  });

  it("returns 0 for a paid-off balance", () => {
    expect(regularPaymentCents(0, 500, "semi_annual", "monthly", 300)).toBe(0);
  });
});

describe("regularPaymentCents (variable, monthly compounding)", () => {
  it("$400,000 at 5.45%, 25 years: $2,444.42", () => {
    // Independent: i = 0.0545/12, P = 400000 i / (1 - (1+i)^-300) = 2444.4204
    expect(regularPaymentCents(400_000_00, 545, "monthly", "monthly", 300)).toBe(2444_42);
  });

  it("is higher than semi-annual compounding at the same nominal rate", () => {
    const monthly = regularPaymentCents(400_000_00, 545, "monthly", "monthly", 300);
    const semi = regularPaymentCents(400_000_00, 545, "semi_annual", "monthly", 300);
    expect(monthly).toBeGreaterThan(semi);
  });
});

describe("prime rate lookup", () => {
  it("uses the latest rate on or before the date", () => {
    expect(primeRateOn(primeHistory, utcDate(2024, 6, 5))).toBe(720);
    expect(primeRateOn(primeHistory, utcDate(2024, 6, 6))).toBe(695);
    expect(primeRateOn(primeHistory, utcDate(2025, 1, 1))).toBe(670);
  });

  it("returns null before the first entry", () => {
    expect(primeRateOn(primeHistory, utcDate(2020, 1, 1))).toBeNull();
  });

  it("does not depend on the order of the history", () => {
    expect(primeRateOn([...primeHistory].reverse(), utcDate(2024, 7, 1))).toBe(695);
  });

  it("variable rate = prime + spread", () => {
    const variable: MortgageTerms = {
      ...fixed500k,
      type: "variable",
      annualRateBps: null,
      spreadFromPrimeBps: -50,
      variablePaymentStyle: "adjustable_payment",
      compounding: "monthly",
    };
    expect(annualRateOn(variable, primeHistory, utcDate(2024, 8, 1))).toBe(620);
  });

  it("throws a clear error when no prime rate is on file", () => {
    const variable: MortgageTerms = {
      ...fixed500k,
      type: "variable",
      annualRateBps: null,
      spreadFromPrimeBps: 0,
      variablePaymentStyle: "fixed_payment",
    };
    expect(() => annualRateOn(variable, [], utcDate(2024, 1, 1))).toThrow(/prime/i);
  });
});

describe("paymentDate", () => {
  it("monthly payments keep the day and clamp to month end, including leap-year February", () => {
    const start = utcDate(2024, 1, 31);
    expect(paymentDate(start, "monthly", 1)).toEqual(utcDate(2024, 2, 29));
    expect(paymentDate(start, "monthly", 2)).toEqual(utcDate(2024, 3, 31));
    expect(paymentDate(start, "monthly", 13)).toEqual(utcDate(2025, 2, 28));
  });

  it("bi-weekly and weekly step by 14 and 7 days", () => {
    const start = utcDate(2024, 2, 22);
    expect(paymentDate(start, "biweekly", 1)).toEqual(utcDate(2024, 3, 7));
    expect(paymentDate(start, "weekly", 1)).toEqual(utcDate(2024, 2, 29));
  });
});

describe("buildSchedule", () => {
  it("first fixed payment splits into $2,061.96 interest and $846.06 principal", () => {
    const [first] = buildSchedule(fixed500k, [], utcDate(2024, 2, 15));
    expect(first.date).toEqual(utcDate(2024, 2, 15));
    expect(first.paymentCents).toBe(2908_02);
    expect(first.interestCents).toBe(2061_96);
    expect(first.principalCents).toBe(846_06);
    expect(first.balanceCents).toBe(500_000_00 - 846_06);
  });

  it("pays the mortgage off at the end of the amortization", () => {
    const rows = buildSchedule(fixed500k, [], utcDate(2060, 1, 1));
    const last = rows.at(-1)!;
    expect(last.balanceCents).toBe(0);
    // Rounding the payment to the cent can shift the payoff by at most one payment.
    expect(Math.abs(rows.length - 300)).toBeLessThanOrEqual(1);
    expect(last.paymentCents).toBeLessThanOrEqual(2908_02);
  });

  it("0% mortgage: every payment is all principal", () => {
    const zero = { ...fixed500k, annualRateBps: 0, principalCents: 300_000_00 };
    const rows = buildSchedule(zero, [], utcDate(2060, 1, 1));
    expect(rows).toHaveLength(300);
    expect(rows.every((r) => r.interestCents === 0)).toBe(true);
    expect(rows.at(-1)!.balanceCents).toBe(0);
  });

  it("adjustable-payment variable: payment is recalculated when prime changes", () => {
    const adjustable: MortgageTerms = {
      ...fixed500k,
      type: "variable",
      annualRateBps: null,
      spreadFromPrimeBps: -100,
      variablePaymentStyle: "adjustable_payment",
      compounding: "monthly",
      termStart: utcDate(2024, 5, 1),
    };
    // Prime 7.20% until Jun 6, then 6.95%, then 6.70% from Jul 25.
    const rows = buildSchedule(adjustable, primeHistory, utcDate(2024, 9, 1));
    expect(rows.map((r) => r.annualRateBps)).toEqual([620, 595, 570, 570]);
    expect(rows[1].paymentCents).toBeLessThan(rows[0].paymentCents);
    expect(rows[2].paymentCents).toBeLessThan(rows[1].paymentCents);
    expect(rows[3].paymentCents).toBe(rows[2].paymentCents);
    // The new payment re-amortizes the balance over the remaining 299 months.
    expect(rows[1].paymentCents).toBe(
      regularPaymentCents(rows[0].balanceCents, 595, "monthly", "monthly", 299),
    );
  });

  it("fixed-payment variable: payment stays the same, split shifts when rates rise", () => {
    const fixedPayment: MortgageTerms = {
      ...fixed500k,
      type: "variable",
      annualRateBps: null,
      spreadFromPrimeBps: -50,
      variablePaymentStyle: "fixed_payment",
      compounding: "monthly",
      termStart: utcDate(2024, 1, 1),
    };
    const rising: PrimeRatePoint[] = [
      { effectiveDate: utcDate(2023, 1, 1), primeRateBps: 500 },
      { effectiveDate: utcDate(2024, 3, 15), primeRateBps: 650 },
    ];
    const rows = buildSchedule(fixedPayment, rising, utcDate(2024, 5, 1));
    expect(new Set(rows.map((r) => r.paymentCents)).size).toBe(1);
    expect(rows[2].interestCents).toBeGreaterThan(rows[1].interestCents);
    expect(rows[2].principalCents).toBeLessThan(rows[1].principalCents);
  });

  it("fixed-payment variable past the trigger rate: balance grows", () => {
    const fixedPayment: MortgageTerms = {
      ...fixed500k,
      type: "variable",
      annualRateBps: null,
      spreadFromPrimeBps: 0,
      variablePaymentStyle: "fixed_payment",
      compounding: "monthly",
      paymentCents: 2000_00,
      principalCents: 400_000_00,
      termStart: utcDate(2024, 1, 1),
    };
    // $2,000/month on $400,000 covers interest only below 6.00%. Prime jumps to 7%.
    const shock: PrimeRatePoint[] = [
      { effectiveDate: utcDate(2023, 1, 1), primeRateBps: 400 },
      { effectiveDate: utcDate(2024, 2, 15), primeRateBps: 700 },
    ];
    const rows = buildSchedule(fixedPayment, shock, utcDate(2024, 4, 1));
    expect(rows[0].paymentBelowInterest).toBe(false);
    expect(rows[1].paymentBelowInterest).toBe(true);
    expect(rows[1].principalCents).toBeLessThan(0);
    expect(rows[2].balanceCents).toBeGreaterThan(rows[1].balanceCents);
  });
});

describe("paymentsBetweenCents", () => {
  it("counts three bi-weekly payments in a month that has three", () => {
    // Payments every 14 days from Jan 4, 2024: Jan 18, Feb 1, 15, 29 -> 3 in February 2024.
    const biweekly = {
      ...fixed500k,
      termStart: utcDate(2024, 1, 4),
      paymentFrequency: "biweekly" as const,
    };
    const total = paymentsBetweenCents(biweekly, [], utcDate(2024, 2, 1), utcDate(2024, 2, 29));
    expect(total).toBe(3 * 1340_68);
  });

  it("counts one monthly payment per month", () => {
    const total = paymentsBetweenCents(fixed500k, [], utcDate(2024, 3, 1), utcDate(2024, 3, 31));
    expect(total).toBe(2908_02);
  });

  it("is 0 before the first payment", () => {
    const total = paymentsBetweenCents(fixed500k, [], utcDate(2024, 1, 1), utcDate(2024, 1, 31));
    expect(total).toBe(0);
  });
});

describe("remainingAmortizationMonths", () => {
  it("matches the closed-form answer (independent: 286.24 months)", () => {
    // B = 400000, P = 2500, i = 0.0545/12: n = -ln(1 - B i / P) / ln(1 + i) = 286.2399
    const months = remainingAmortizationMonths(400_000_00, 2500_00, 545, "monthly", "monthly");
    expect(months).toBeCloseTo(286.24, 2);
  });

  it("is null when the payment doesn't cover the interest", () => {
    expect(remainingAmortizationMonths(400_000_00, 2000_00, 700, "monthly", "monthly")).toBeNull();
  });

  it("is balance / payment at 0%", () => {
    expect(remainingAmortizationMonths(12_000_00, 1_000_00, 0, "monthly", "monthly")).toBe(12);
  });

  it("converts bi-weekly periods to months", () => {
    // 0%: 26 payments of $1,000 = 12 months.
    expect(remainingAmortizationMonths(26_000_00, 1_000_00, 0, "monthly", "biweekly")).toBe(12);
  });
});

describe("triggerRateBps", () => {
  it("$2,000/month on $400,000 with monthly compounding: exactly 6.00%", () => {
    // Interest-only rate per month = 2000 / 400000 = 0.5%; nominal = 12 * 0.5% = 6%.
    expect(triggerRateBps(400_000_00, 2000_00, "monthly", "monthly")).toBe(600);
  });

  it("semi-annual compounding gives a slightly higher nominal trigger rate", () => {
    // 2 * ((1.005)^6 - 1) = 6.0755% -> 607 bps
    expect(triggerRateBps(400_000_00, 2000_00, "semi_annual", "monthly")).toBe(607);
  });
});

describe("mortgageSnapshot", () => {
  it("reports the fixed mortgage state after some payments", () => {
    const snap = mortgageSnapshot(fixed500k, [], utcDate(2024, 4, 20));
    expect(snap.paymentsMade).toBe(3);
    expect(snap.paymentCents).toBe(2908_02);
    expect(snap.annualRateBps).toBe(500);
    expect(snap.triggerRateBps).toBeNull();
    expect(snap.triggerHeadroomBps).toBeNull();
    expect(snap.triggerRateHit).toBe(false);
    expect(snap.remainingAmortizationMonths).toBeCloseTo(297, 0);
  });

  it("flags the trigger rate for a fixed-payment variable mortgage", () => {
    const terms: MortgageTerms = {
      ...fixed500k,
      type: "variable",
      annualRateBps: null,
      spreadFromPrimeBps: 0,
      variablePaymentStyle: "fixed_payment",
      compounding: "monthly",
      paymentCents: 2000_00,
      principalCents: 400_000_00,
      termStart: utcDate(2024, 1, 1),
    };
    const shock: PrimeRatePoint[] = [
      { effectiveDate: utcDate(2023, 1, 1), primeRateBps: 400 },
      { effectiveDate: utcDate(2024, 2, 15), primeRateBps: 700 },
    ];
    const snap = mortgageSnapshot(terms, shock, utcDate(2024, 3, 10));
    expect(snap.triggerRateHit).toBe(true);
    expect(snap.remainingAmortizationMonths).toBeNull();
    expect(snap.triggerRateBps).toBeLessThan(700);
    expect(snap.triggerHeadroomBps).toBe(snap.triggerRateBps! - 700);
    expect(snap.nextPrincipalCents).toBeLessThan(0);
  });

  it("before the first payment, uses the opening balance", () => {
    const snap = mortgageSnapshot(fixed500k, [], utcDate(2024, 1, 20));
    expect(snap.paymentsMade).toBe(0);
    expect(snap.estimatedBalanceCents).toBe(500_000_00);
    expect(snap.nextInterestCents).toBe(2061_96);
  });

  it("adjustable mortgage: shows the new payment right after a prime change", () => {
    const adjustable: MortgageTerms = {
      ...fixed500k,
      type: "variable",
      annualRateBps: null,
      spreadFromPrimeBps: -100,
      variablePaymentStyle: "adjustable_payment",
      compounding: "monthly",
      termStart: utcDate(2024, 5, 1),
    };
    // Last payment Jul 1 at 5.95%; prime drops Jul 25, so the next payment is lower.
    const snap = mortgageSnapshot(adjustable, primeHistory, utcDate(2024, 7, 26));
    expect(snap.annualRateBps).toBe(570);
    const rows = buildSchedule(adjustable, primeHistory, utcDate(2024, 7, 26));
    expect(snap.paymentCents).toBeLessThan(rows.at(-1)!.paymentCents);
  });
});

describe("balanceGapCents", () => {
  it("is estimated minus statement", () => {
    expect(balanceGapCents(495_541_34, 497_350_00)).toBe(-1808_66);
    expect(balanceGapCents(100_00, 100_00)).toBe(0);
  });
});
