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

/** Expenses falling in a month: one-off expenses dated in it plus active recurring ones. */
export function expensesForMonthCents(expenses: readonly ExpenseInput[], month: MonthKey): number {
  const { start, end } = monthBounds(month);
  let total = 0;
  for (const e of expenses) {
    if (!e.recurring) {
      if (e.date.getTime() >= start.getTime() && e.date.getTime() <= end.getTime()) {
        total += e.amountCents;
      }
      continue;
    }
    const occurrence = dueDateInMonth(month, e.date.getUTCDate());
    if (monthKeyOf(e.date) <= month && occurrence.getTime() >= e.date.getTime()) {
      total += e.amountCents;
    }
  }
  return total;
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
