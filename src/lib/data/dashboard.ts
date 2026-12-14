import "server-only";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { autoSyncPrimeRates } from "@/lib/rates/sync";
import { monthBounds, monthKeyOf, todayInTimeZone, type MonthKey } from "@/lib/dates";
import {
  propertyMonthCashFlow,
  totalCashFlow,
  type CashFlowTotals,
  type PropertyMonthInput,
  type PropertyMonthCashFlow,
} from "@/lib/finance/cashflow";
import type { PrimeRatePoint } from "@/lib/finance/mortgage";
import { renewalReminders, type RenewalReminder } from "@/lib/finance/renewal";
import { overdueRent, type RentStatus } from "@/lib/finance/rent";
import { summarizeVacancyLoss } from "@/lib/finance/vacancy";
import { toMortgageTerms } from "./mappers";
import { getCurrentPortfolioId } from "./portfolio";

export interface DashboardData {
  month: MonthKey;
  today: Date;
  totals: CashFlowTotals;
  rows: (PropertyMonthCashFlow & { propertyName: string; error: string | null })[];
  overdue: (RentStatus & {
    tenantName: string;
    unitName: string;
    propertyId: string;
    propertyName: string;
  })[];
  vacantUnits: { id: string; name: string; propertyName: string; lossCents: number }[];
  renewals: (RenewalReminder<{ id: string; lender: string; termEnd: Date }> & {
    propertyName: string;
  })[];
}

/**
 * Prime rate history for mortgage math. Fetches fresh rates from the Bank of Canada first when
 * they're due (at most every 12 hours), so opening the app is enough to stay current.
 */
export async function loadPrimeHistory() {
  await connection();
  await autoSyncPrimeRates();
  return db.rateHistory.findMany({
    select: { effectiveDate: true, primeRateBps: true },
    orderBy: { effectiveDate: "asc" },
  });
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

/** Load everything the dashboard shows for a month (null = the current month in Toronto). */
export async function loadDashboard(requestedMonth: MonthKey | null): Promise<DashboardData> {
  const portfolioId = await getCurrentPortfolioId();
  const today = todayInTimeZone();
  const month = requestedMonth ?? monthKeyOf(today);
  const [properties, primeHistory] = await Promise.all([
    db.property.findMany({
      where: { portfolioId },
      orderBy: { name: "asc" },
      include: {
        mortgages: true,
        expenses: true,
        units: {
          orderBy: { name: "asc" },
          include: { vacancies: true, leases: { include: { rentPayments: true } } },
        },
      },
    }),
    loadPrimeHistory(),
  ]);

  const rows: DashboardData["rows"] = [];
  const overdue: DashboardData["overdue"] = [];
  const vacancyInputs = [];
  const renewals: DashboardData["renewals"] = [];

  for (const p of properties) {
    const leases = p.units.flatMap((u) => u.leases);
    const payments = leases.flatMap((l) => l.rentPayments);
    const input = {
      propertyId: p.id,
      leases,
      payments,
      mortgages: p.mortgages.map(toMortgageTerms),
      expenses: p.expenses,
      units: p.units.map((u) => ({ marketRentCents: u.marketRentCents, vacancies: u.vacancies })),
    };
    rows.push({ ...propertyMonthRow(input, month, primeHistory, today), propertyName: p.name });

    for (const r of renewalReminders(p.mortgages, today)) {
      renewals.push({ ...r, propertyName: p.name });
    }

    for (const u of p.units) {
      for (const status of overdueRent(u.leases, payments, today)) {
        const lease = u.leases.find((l) => l.id === status.leaseId)!;
        overdue.push({
          ...status,
          tenantName: lease.tenantName,
          unitName: u.name,
          propertyId: p.id,
          propertyName: p.name,
        });
      }
      vacancyInputs.push({
        unitId: u.id,
        propertyId: p.id,
        marketRentCents: u.marketRentCents,
        periods: u.vacancies,
        name: u.name,
        status: u.status,
        propertyName: p.name,
      });
    }
  }

  const { start, end } = monthBounds(month);
  const vacancy = summarizeVacancyLoss(vacancyInputs, start, end, today);
  const vacantUnits = vacancyInputs
    .filter((u) => u.status === "vacant" || vacancy.byUnit[u.unitId] > 0)
    .map((u) => ({
      id: u.unitId,
      name: u.name,
      propertyName: u.propertyName,
      lossCents: vacancy.byUnit[u.unitId],
    }));

  overdue.sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
  renewals.sort((a, b) => a.daysLeft - b.daysLeft);
  return {
    month,
    today,
    totals: totalCashFlow(rows, month),
    rows,
    overdue,
    vacantUnits,
    renewals,
  };
}
