// Monthly cash flow per property and in total.
//
//   net cash flow = rent received - mortgage payments - expenses
//
// Expected rent and vacancy loss are reported alongside (they aren't cash, so they're not part
// of net cash flow) so late/missing rent and empty units stand out.

import { dueDateInMonth, monthBounds, monthKeyOf, type MonthKey } from "@/lib/dates";
import { paymentsBetweenCents, type MortgageTerms, type PrimeRatePoint } from "./mortgage";
import {
  expectedRentCents,
  receivedRentCents,
  type LeaseInput,
  type RentPaymentInput,
} from "./rent";
import { vacancyLossCents, type VacancyInterval } from "./vacancy";

export interface ExpenseInput {
  amountCents: number;
  date: Date;
  /** Repeats monthly on the same day (clamped to month end) from `date` onward. */
  recurring: boolean;
}

/**
 * Each expense falling in a month, with the date it falls on: one-off expenses dated in it,
 * plus active recurring ones (on the same day each month, clamped to month end).
 */
export function expenseOccurrencesInMonth<T extends ExpenseInput>(
  expenses: readonly T[],
  month: MonthKey,
): { expense: T; date: Date }[] {
  const { start, end } = monthBounds(month);
  const result: { expense: T; date: Date }[] = [];
  for (const e of expenses) {
    if (!e.recurring) {
      if (e.date.getTime() >= start.getTime() && e.date.getTime() <= end.getTime()) {
        result.push({ expense: e, date: e.date });
      }
      continue;
    }
    const occurrence = dueDateInMonth(month, e.date.getUTCDate());
    if (monthKeyOf(e.date) <= month && occurrence.getTime() >= e.date.getTime()) {
      result.push({ expense: e, date: occurrence });
    }
  }
  return result;
}

/** Expenses falling in a month: one-off expenses dated in it plus active recurring ones. */
export function expensesForMonthCents(expenses: readonly ExpenseInput[], month: MonthKey): number {
  return expenseOccurrencesInMonth(expenses, month).reduce(
    (total, o) => total + o.expense.amountCents,
    0,
  );
}

export interface PropertyMonthInput {
  propertyId: string;
  leases: readonly LeaseInput[];
  payments: readonly RentPaymentInput[];
  mortgages: readonly MortgageTerms[];
  expenses: readonly ExpenseInput[];
  units: readonly { marketRentCents: number; vacancies: readonly VacancyInterval[] }[];
}

export interface PropertyMonthCashFlow {
  propertyId: string;
  month: MonthKey;
  expectedRentCents: number;
  rentReceivedCents: number;
  /** expected - received (positive = rent still missing). */
  rentShortfallCents: number;
  mortgageCents: number;
  expensesCents: number;
  /** mortgage + expenses */
  moneyOutCents: number;
  /** rent received - mortgage - expenses */
  netCents: number;
  vacancyLossCents: number;
}

export function propertyMonthCashFlow(
  input: PropertyMonthInput,
  month: MonthKey,
  primeHistory: readonly PrimeRatePoint[],
  asOf: Date,
): PropertyMonthCashFlow {
  const { start, end } = monthBounds(month);
  const expected = expectedRentCents(input.leases, input.payments, month);
  const received = receivedRentCents(input.leases, input.payments, month);
  const mortgage = input.mortgages.reduce(
    (total, m) => total + paymentsBetweenCents(m, primeHistory, start, end),
    0,
  );
  const expenses = expensesForMonthCents(input.expenses, month);
  const vacancy = input.units.reduce(
    (total, u) => total + vacancyLossCents(u.marketRentCents, u.vacancies, start, end, asOf),
    0,
  );
  return {
    propertyId: input.propertyId,
    month,
    expectedRentCents: expected,
    rentReceivedCents: received,
    rentShortfallCents: expected - received,
    mortgageCents: mortgage,
    expensesCents: expenses,
    moneyOutCents: mortgage + expenses,
    netCents: received - mortgage - expenses,
    vacancyLossCents: vacancy,
  };
}

/**
 * One property's cash flow for a month. If its mortgage math fails (e.g. a variable mortgage
 * with no prime rate on file), the row is computed without mortgages and carries the error, so
 * one bad record doesn't hide everything else.
 */
export function propertyMonthRow(
  input: PropertyMonthInput,
  month: MonthKey,
  primeHistory: readonly PrimeRatePoint[],
  today: Date,
): PropertyMonthCashFlow & { error: string | null } {
  try {
    return { ...propertyMonthCashFlow(input, month, primeHistory, today), error: null };
  } catch (error) {
    return {
      ...propertyMonthCashFlow({ ...input, mortgages: [] }, month, primeHistory, today),
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export type CashFlowTotals = Omit<PropertyMonthCashFlow, "propertyId">;

/** Add up the per-property rows into portfolio totals. */
export function totalCashFlow(
  rows: readonly PropertyMonthCashFlow[],
  month: MonthKey,
): CashFlowTotals {
  const sum = (pick: (r: PropertyMonthCashFlow) => number) =>
    rows.reduce((total, r) => total + pick(r), 0);
  return {
    month,
    expectedRentCents: sum((r) => r.expectedRentCents),
    rentReceivedCents: sum((r) => r.rentReceivedCents),
    rentShortfallCents: sum((r) => r.rentShortfallCents),
    mortgageCents: sum((r) => r.mortgageCents),
    expensesCents: sum((r) => r.expensesCents),
    moneyOutCents: sum((r) => r.moneyOutCents),
    netCents: sum((r) => r.netCents),
    vacancyLossCents: sum((r) => r.vacancyLossCents),
  };
}
