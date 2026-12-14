// The spreadsheet export's contents, as plain rows (money in cents). Pure: no database, no
// Excel. Every figure comes from the same finance functions the dashboard uses, so the file
// always agrees with the app.

import {
  EXPENSE_CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  type ExpenseCategory,
  type PaymentMethod,
} from "@/lib/constants";
import { monthBounds, type MonthKey } from "@/lib/dates";
import {
  expenseOccurrencesInMonth,
  propertyMonthRow,
  type ExpenseInput,
} from "@/lib/finance/cashflow";
import { paymentsBetween, type MortgageTerms, type PrimeRatePoint } from "@/lib/finance/mortgage";
import { rentStatusFor, type LeaseInput, type RentPaymentInput } from "@/lib/finance/rent";
import type { VacancyInterval } from "@/lib/finance/vacancy";
import { rentBadge } from "@/lib/rent-badge";

export interface ReportProperty {
  id: string;
  name: string;
  units: {
    name: string;
    marketRentCents: number;
    vacancies: readonly VacancyInterval[];
    leases: (LeaseInput & {
      tenantName: string;
      rentPayments: (RentPaymentInput & {
        paidDate: Date | null;
        method: string | null;
        reference: string | null;
      })[];
    })[];
  }[];
  mortgages: { lender: string; terms: MortgageTerms }[];
  expenses: (ExpenseInput & {
    category: string;
    description: string | null;
    unitName: string | null;
  })[];
}

export interface SummaryRow {
  property: string;
  expectedRentCents: number;
  rentReceivedCents: number;
  notReceivedCents: number;
  mortgageCents: number;
  expensesCents: number;
  moneyOutCents: number;
  netCents: number;
  vacancyLossCents: number;
  note: string | null;
}

export interface RentRow {
  month: MonthKey;
  property: string;
  unit: string;
  tenant: string;
  dueDate: Date;
  dueCents: number;
  paidCents: number;
  owingCents: number;
  status: string;
  paidDate: Date | null;
  method: string | null;
  reference: string | null;
}

export interface ExpenseRow {
  date: Date;
  property: string;
  unit: string | null;
  category: string;
  description: string | null;
  amountCents: number;
  recurring: boolean;
}

export interface MortgageRow {
  date: Date;
  property: string;
  lender: string;
  paymentCents: number;
  interestCents: number;
  principalCents: number;
  balanceCents: number;
}

export interface Report {
  summary: SummaryRow[];
  total: SummaryRow;
  rent: RentRow[];
  expenses: ExpenseRow[];
  mortgages: MortgageRow[];
  /** Mortgages that couldn't be calculated (e.g. no prime rate on file). */
  problems: string[];
}

/** Everything in the export for these months (one month, or the 12 of a year). */
export function buildReport(
  properties: readonly ReportProperty[],
  months: readonly MonthKey[],
  primeHistory: readonly PrimeRatePoint[],
  today: Date,
): Report {
  const summary: SummaryRow[] = [];
  const rent: RentRow[] = [];
  const expenses: ExpenseRow[] = [];
  const mortgages: MortgageRow[] = [];
  const problems: string[] = [];

  for (const p of properties) {
    const leases = p.units.flatMap((u) => u.leases);
    const payments = leases.flatMap((l) => l.rentPayments);
    const row: SummaryRow = { ...emptySummary(p.name) };
    const notes = new Set<string>();

    for (const month of months) {
      const cash = propertyMonthRow(
        {
          propertyId: p.id,
          leases,
          payments,
          mortgages: p.mortgages.map((m) => m.terms),
          expenses: p.expenses,
          units: p.units,
        },
        month,
        primeHistory,
        today,
      );
      row.expectedRentCents += cash.expectedRentCents;
      row.rentReceivedCents += cash.rentReceivedCents;
      row.notReceivedCents += cash.rentShortfallCents;
      row.mortgageCents += cash.mortgageCents;
      row.expensesCents += cash.expensesCents;
      row.moneyOutCents += cash.moneyOutCents;
      row.netCents += cash.netCents;
      row.vacancyLossCents += cash.vacancyLossCents;
      if (cash.error) notes.add(`Mortgage not included: ${cash.error}`);

      for (const u of p.units) {
        for (const lease of u.leases) {
          const status = rentStatusFor(lease, payments, month, today);
          if (!status) continue;
          const payment = lease.rentPayments.find((x) => x.period === month);
          rent.push({
            month,
            property: p.name,
            unit: u.name,
            tenant: lease.tenantName,
            dueDate: status.dueDate,
            dueCents: status.dueCents,
            paidCents: status.paidCents,
            owingCents: status.outstandingCents,
            status: rentBadge(status).label,
            paidDate: payment?.paidDate ?? null,
            method: payment?.method
              ? (PAYMENT_METHOD_LABELS[payment.method as PaymentMethod] ?? payment.method)
              : null,
            reference: payment?.reference ?? null,
          });
        }
      }

      for (const { expense: e, date } of expenseOccurrencesInMonth(p.expenses, month)) {
        expenses.push({
          date,
          property: p.name,
          unit: e.unitName,
          category: EXPENSE_CATEGORY_LABELS[e.category as ExpenseCategory] ?? e.category,
          description: e.description,
          amountCents: e.amountCents,
          recurring: e.recurring,
        });
      }
    }

    // Mortgage payments over the whole period, one row per payment.
    const start = monthBounds(months[0]).start;
    const end = monthBounds(months[months.length - 1]).end;
    for (const m of p.mortgages) {
      try {
        for (const s of paymentsBetween(m.terms, primeHistory, start, end)) {
          mortgages.push({
            date: s.date,
            property: p.name,
            lender: m.lender,
            paymentCents: s.paymentCents,
            interestCents: s.interestCents,
            principalCents: s.principalCents,
            balanceCents: s.balanceCents,
          });
        }
      } catch (error) {
        problems.push(
          `${p.name} - ${m.lender}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    row.note = notes.size ? [...notes].join(" ") : null;
    summary.push(row);
  }

  const total = emptySummary("Total");
  for (const r of summary) {
    total.expectedRentCents += r.expectedRentCents;
    total.rentReceivedCents += r.rentReceivedCents;
    total.notReceivedCents += r.notReceivedCents;
    total.mortgageCents += r.mortgageCents;
    total.expensesCents += r.expensesCents;
    total.moneyOutCents += r.moneyOutCents;
    total.netCents += r.netCents;
    total.vacancyLossCents += r.vacancyLossCents;
  }

  const byDate = <T extends { date: Date; property: string }>(a: T, b: T) =>
    a.date.getTime() - b.date.getTime() || a.property.localeCompare(b.property);
  rent.sort(
    (a, b) =>
      a.dueDate.getTime() - b.dueDate.getTime() ||
      a.property.localeCompare(b.property) ||
      a.unit.localeCompare(b.unit),
  );
  expenses.sort(byDate);
  mortgages.sort(byDate);

  return { summary, total, rent, expenses, mortgages, problems };
}

function emptySummary(property: string): SummaryRow {
  return {
    property,
    expectedRentCents: 0,
    rentReceivedCents: 0,
    notReceivedCents: 0,
    mortgageCents: 0,
    expensesCents: 0,
    moneyOutCents: 0,
    netCents: 0,
    vacancyLossCents: 0,
    note: null,
  };
}

/** The months covered by an export: one month, or all 12 of a year. */
export function exportMonths(period: { month: MonthKey } | { year: number }): MonthKey[] {
  if ("month" in period) return [period.month];
  return Array.from(
    { length: 12 },
    (_, i) => `${period.year}-${String(i + 1).padStart(2, "0")}` as MonthKey,
  );
}
