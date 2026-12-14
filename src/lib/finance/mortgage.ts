// Canadian mortgage math. Pure functions only: no database, no UI.
//
// Key facts (see README "Mortgage math assumptions"):
// - Rates are quoted as a NOMINAL annual rate with a compounding frequency. Canadian fixed-rate
//   mortgages compound semi-annually (Interest Act). Variable-rate compounding depends on the
//   lender (monthly is the common default), so it's a per-mortgage setting.
// - For a payment frequency of n payments/year and compounding of m times/year, the interest
//   rate per payment period is:  i = (1 + j/m)^(m/n) - 1   (j = nominal annual rate).
// - Level payment for balance B over N payments:  P = B * i / (1 - (1 + i)^-N);  P = B/N at 0%.
// - Accelerated bi-weekly = the monthly payment / 2, paid 26 times a year.
//
// Money in and out is integer cents. Intermediate math uses floating point (rates are not
// money) and every money result is rounded to the nearest cent exactly once.

import type {
  Compounding,
  MortgageType,
  PaymentFrequency,
  VariablePaymentStyle,
} from "@/lib/constants";
import { addDays, addMonthsClamped } from "@/lib/dates";

export interface MortgageTerms {
  type: MortgageType;
  /** Balance at termStart, in cents. */
  principalCents: number;
  /** Fixed only: nominal annual rate in basis points (489 = 4.89%). */
  annualRateBps: number | null;
  /** Variable only: spread over prime in bps (-50 = prime - 0.50%). */
  spreadFromPrimeBps: number | null;
  /** Variable only. */
  variablePaymentStyle: VariablePaymentStyle | null;
  compounding: Compounding;
  /** Contractual payment if known; otherwise it's calculated at termStart. */
  paymentCents: number | null;
  /** Remaining amortization at termStart, in months. */
  amortizationMonths: number;
  termStart: Date;
  termEnd: Date;
  paymentFrequency: PaymentFrequency;
}

export interface PrimeRatePoint {
  effectiveDate: Date;
  primeRateBps: number;
}

export function paymentsPerYear(frequency: PaymentFrequency): number {
  switch (frequency) {
    case "monthly":
      return 12;
    case "biweekly":
    case "accelerated_biweekly":
      return 26;
    case "weekly":
      return 52;
  }
}

export function compoundingsPerYear(compounding: Compounding): number {
  return compounding === "semi_annual" ? 2 : 12;
}

/** Interest rate per payment period (a fraction, e.g. 0.004123915 for 5% semi-annual monthly). */
export function periodicRate(
  annualRateBps: number,
  compounding: Compounding,
  frequency: PaymentFrequency,
): number {
  if (annualRateBps < 0) throw new Error("Interest rate cannot be negative");
  const j = annualRateBps / 10_000;
  const m = compoundingsPerYear(compounding);
  const n = paymentsPerYear(frequency);
  return Math.pow(1 + j / m, m / n) - 1;
}

/** Convert a per-period rate back to a nominal annual rate in (fractional) basis points. */
export function nominalAnnualRateBps(
  ratePerPeriod: number,
  compounding: Compounding,
  frequency: PaymentFrequency,
): number {
  const m = compoundingsPerYear(compounding);
  const n = paymentsPerYear(frequency);
  return m * (Math.pow(1 + ratePerPeriod, n / m) - 1) * 10_000;
}

/** Unrounded level payment. `periods` may be fractional (e.g. 13 months bi-weekly). */
function levelPayment(balance: number, ratePerPeriod: number, periods: number): number {
  if (periods <= 0) throw new Error("Amortization must be positive");
  if (ratePerPeriod === 0) return balance / periods;
  return (balance * ratePerPeriod) / (1 - Math.pow(1 + ratePerPeriod, -periods));
}

/**
 * Regular payment (cents) that pays off `balanceCents` over `amortizationMonths`
 * at the given nominal annual rate, compounding and payment frequency.
 */
export function regularPaymentCents(
  balanceCents: number,
  annualRateBps: number,
  compounding: Compounding,
  frequency: PaymentFrequency,
  amortizationMonths: number,
): number {
  if (balanceCents <= 0) return 0;
  if (frequency === "accelerated_biweekly") {
    // Half of the monthly payment, paid every two weeks (26 a year = 13 "months" of payments).
    const monthlyRate = periodicRate(annualRateBps, compounding, "monthly");
    return Math.round(levelPayment(balanceCents, monthlyRate, amortizationMonths) / 2);
  }
  const rate = periodicRate(annualRateBps, compounding, frequency);
  const periods = (amortizationMonths * paymentsPerYear(frequency)) / 12;
  return Math.round(levelPayment(balanceCents, rate, periods));
}

/** The prime rate in effect on `date`: the latest entry on or before it, or null. */
export function primeRateOn(history: readonly PrimeRatePoint[], date: Date): number | null {
  let best: PrimeRatePoint | null = null;
  for (const point of history) {
    if (point.effectiveDate.getTime() <= date.getTime()) {
      if (!best || point.effectiveDate.getTime() > best.effectiveDate.getTime()) best = point;
    }
  }
  return best ? best.primeRateBps : null;
}

/** Annual rate (bps) that applies on `date`: the fixed rate, or prime + spread for variable. */
export function annualRateOn(
  terms: MortgageTerms,
  history: readonly PrimeRatePoint[],
  date: Date,
): number {
  if (terms.type === "fixed") {
    if (terms.annualRateBps === null) throw new Error("Fixed mortgage is missing its rate");
    return terms.annualRateBps;
  }
  const prime = primeRateOn(history, date);
  if (prime === null) {
    throw new Error("No prime rate on file for this date; add one under Rates first");
  }
  return Math.max(0, prime + (terms.spreadFromPrimeBps ?? 0));
}

/** The k-th payment date after termStart (k = 1 is the first payment). */
export function paymentDate(termStart: Date, frequency: PaymentFrequency, k: number): Date {
  switch (frequency) {
    case "monthly":
      return addMonthsClamped(termStart, k);
    case "biweekly":
    case "accelerated_biweekly":
      return addDays(termStart, 14 * k);
    case "weekly":
      return addDays(termStart, 7 * k);
  }
}

export interface ScheduleRow {
  /** 1-based payment number. */
  number: number;
  date: Date;
  annualRateBps: number;
  paymentCents: number;
  interestCents: number;
  /** Negative when the payment doesn't cover the interest (balance grows). */
  principalCents: number;
  balanceCents: number;
  /** True when the payment didn't cover the interest (trigger rate reached). */
  paymentBelowInterest: boolean;
}

/** The payment that applies at termStart (contractual if known, else calculated). */
export function initialPaymentCents(
  terms: MortgageTerms,
  history: readonly PrimeRatePoint[],
): number {
  if (terms.paymentCents !== null) return terms.paymentCents;
  return regularPaymentCents(
    terms.principalCents,
    annualRateOn(terms, history, terms.termStart),
    terms.compounding,
    terms.paymentFrequency,
    terms.amortizationMonths,
  );
}

/**
 * Simulate every payment from termStart through `until` (inclusive).
 *
 * Simplification: the rate in effect on a payment date applies to that whole payment period
 * (real lenders accrue daily, so a mid-period rate change is off by a few days of interest).
 * Payments continue past termEnd, assuming renewal on the same terms.
 */
export function buildSchedule(
  terms: MortgageTerms,
  history: readonly PrimeRatePoint[],
  until: Date,
): ScheduleRow[] {
  const rows: ScheduleRow[] = [];
  const n = paymentsPerYear(terms.paymentFrequency);
  const adjustable =
    terms.type === "variable" && terms.variablePaymentStyle === "adjustable_payment";

  let balance = terms.principalCents;
  let payment = initialPaymentCents(terms, history);
  let lastRate = annualRateOn(terms, history, terms.termStart);
  // Safety cap: 100 years of weekly payments.
  for (let k = 1; balance > 0 && k <= 5200; k++) {
    const date = paymentDate(terms.termStart, terms.paymentFrequency, k);
    if (date.getTime() > until.getTime()) break;

    const rate = annualRateOn(terms, history, date);
    if (adjustable && rate !== lastRate) {
      // Re-amortize the current balance over the remaining amortization at the new rate.
      const remainingMonths = terms.amortizationMonths - ((k - 1) * 12) / n;
      if (remainingMonths > 0) {
        payment = regularPaymentCents(
          balance,
          rate,
          terms.compounding,
          terms.paymentFrequency,
          remainingMonths,
        );
      }
    }
    lastRate = rate;

    const interest = Math.round(
      balance * periodicRate(rate, terms.compounding, terms.paymentFrequency),
    );
    const thisPayment = Math.min(payment, balance + interest); // last payment may be smaller
    const principal = thisPayment - interest;
    balance -= principal;
    rows.push({
      number: k,
      date,
      annualRateBps: rate,
      paymentCents: thisPayment,
      interestCents: interest,
      principalCents: principal,
      balanceCents: balance,
      paymentBelowInterest: thisPayment < interest,
    });
  }
  return rows;
}

/** The scheduled payments with a payment date in [start, end] (inclusive). */
export function paymentsBetween(
  terms: MortgageTerms,
  history: readonly PrimeRatePoint[],
  start: Date,
  end: Date,
): ScheduleRow[] {
  return buildSchedule(terms, history, end).filter((row) => row.date.getTime() >= start.getTime());
}

/** Total mortgage payments with a payment date in [start, end] (inclusive). */
export function paymentsBetweenCents(
  terms: MortgageTerms,
  history: readonly PrimeRatePoint[],
  start: Date,
  end: Date,
): number {
  return paymentsBetween(terms, history, start, end).reduce(
    (total, row) => total + row.paymentCents,
    0,
  );
}

/**
 * Remaining amortization in months for a balance paid with a fixed payment, or null when the
 * payment never pays it off (payment <= interest: the trigger rate has been reached).
 */
export function remainingAmortizationMonths(
  balanceCents: number,
  paymentCents: number,
  annualRateBps: number,
  compounding: Compounding,
  frequency: PaymentFrequency,
): number | null {
  if (balanceCents <= 0) return 0;
  if (paymentCents <= 0) return null;
  const i = periodicRate(annualRateBps, compounding, frequency);
  const n = paymentsPerYear(frequency);
  let periods: number;
  if (i === 0) {
    periods = balanceCents / paymentCents;
  } else {
    const ratio = (balanceCents * i) / paymentCents;
    if (ratio >= 1) return null;
    periods = -Math.log(1 - ratio) / Math.log(1 + i);
  }
  return (periods * 12) / n;
}

/**
 * Trigger rate (bps, rounded down): the annual rate at which `paymentCents` only covers the
 * interest on `balanceCents`. Above it, the balance grows.
 */
export function triggerRateBps(
  balanceCents: number,
  paymentCents: number,
  compounding: Compounding,
  frequency: PaymentFrequency,
): number | null {
  if (balanceCents <= 0) return null;
  const ratePerPeriod = paymentCents / balanceCents;
  // The small epsilon stops float noise (599.9999999) from rounding a true 600 down to 599.
  return Math.floor(nominalAnnualRateBps(ratePerPeriod, compounding, frequency) + 1e-6);
}

export interface MortgageSnapshot {
  asOf: Date;
  annualRateBps: number;
  /** Regular payment that applies now. */
  paymentCents: number;
  /** Estimated balance after the payments made up to asOf. */
  estimatedBalanceCents: number;
  /** Split of the next payment at the current rate. */
  nextInterestCents: number;
  nextPrincipalCents: number;
  /** Months left at the current payment and rate; null = never paid off. */
  remainingAmortizationMonths: number | null;
  /** Variable fixed-payment mortgages only. */
  triggerRateBps: number | null;
  /** How far the rate can rise before the trigger rate (bps); null if not applicable. */
  triggerHeadroomBps: number | null;
  /** True when the current payment doesn't cover the interest. */
  triggerRateHit: boolean;
  paymentsMade: number;
}

export function mortgageSnapshot(
  terms: MortgageTerms,
  history: readonly PrimeRatePoint[],
  asOf: Date,
): MortgageSnapshot {
  const rows = buildSchedule(terms, history, asOf);
  const last = rows.at(-1);
  const balance = last ? last.balanceCents : terms.principalCents;
  const rate = annualRateOn(terms, history, asOf);

  // The payment going forward: for adjustable-payment mortgages it's recalculated when the
  // rate differs from the one used for the last payment.
  let payment = last ? last.paymentCents : initialPaymentCents(terms, history);
  const adjustable =
    terms.type === "variable" && terms.variablePaymentStyle === "adjustable_payment";
  const n = paymentsPerYear(terms.paymentFrequency);
  if (adjustable && last && rate !== last.annualRateBps) {
    const remainingMonths = terms.amortizationMonths - (rows.length * 12) / n;
    if (remainingMonths > 0) {
      payment = regularPaymentCents(
        balance,
        rate,
        terms.compounding,
        terms.paymentFrequency,
        remainingMonths,
      );
    }
  }

  const nextInterest = Math.round(
    balance * periodicRate(rate, terms.compounding, terms.paymentFrequency),
  );
  const fixedPaymentVariable =
    terms.type === "variable" && terms.variablePaymentStyle === "fixed_payment";

  const trigger = fixedPaymentVariable
    ? triggerRateBps(balance, payment, terms.compounding, terms.paymentFrequency)
    : null;

  return {
    asOf,
    annualRateBps: rate,
    paymentCents: payment,
    estimatedBalanceCents: balance,
    nextInterestCents: nextInterest,
    nextPrincipalCents: payment - nextInterest,
    remainingAmortizationMonths: remainingAmortizationMonths(
      balance,
      payment,
      rate,
      terms.compounding,
      terms.paymentFrequency,
    ),
    triggerRateBps: trigger,
    triggerHeadroomBps: trigger === null ? null : trigger - rate,
    triggerRateHit: payment <= nextInterest && balance > 0,
    paymentsMade: rows.length,
  };
}

/**
 * Calculated balance minus the lender's statement balance (cents). Positive = the app thinks
 * more is owed than the statement says (e.g. a prepayment the app doesn't know about).
 */
export function balanceGapCents(
  estimatedBalanceCents: number,
  statementBalanceCents: number,
): number {
  return estimatedBalanceCents - statementBalanceCents;
}
