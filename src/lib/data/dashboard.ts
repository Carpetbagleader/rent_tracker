import "server-only";
import { db } from "@/lib/db";
import { monthBounds, monthKeyOf, todayInTimeZone, type MonthKey } from "@/lib/dates";
import {
  propertyMonthCashFlow,
  totalCashFlow,
  type CashFlowTotals,
  type PropertyMonthCashFlow,
} from "@/lib/finance/cashflow";
import { overdueRent, type RentStatus } from "@/lib/finance/rent";
import { summarizeVacancyLoss } from "@/lib/finance/vacancy";
import { toMortgageTerms } from "./mappers";
import { getCurrentPortfolioId } from "./portfolio";

export interface DashboardData {
  month: MonthKey;
  today: Date;
  totals: CashFlowTotals;
  rows: (PropertyMonthCashFlow & { propertyName: string; error: string | null })[];
  overdue: (RentStatus & { tenantName: string; unitName: string; propertyName: string })[];
  vacantUnits: { id: string; name: string; propertyName: string; lossCents: number }[];
}

export async function loadPrimeHistory() {
  return db.rateHistory.findMany({
    select: { effectiveDate: true, primeRateBps: true },
    orderBy: { effectiveDate: "asc" },
  });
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
    try {
      rows.push({
        ...propertyMonthCashFlow(input, month, primeHistory, today),
        propertyName: p.name,
        error: null,
      });
    } catch (error) {
      // e.g. a variable mortgage with no prime rate on file: show the problem, keep going.
      rows.push({
        ...propertyMonthCashFlow({ ...input, mortgages: [] }, month, primeHistory, today),
        propertyName: p.name,
        error: error instanceof Error ? error.message : String(error),
      });
    }

    for (const u of p.units) {
      for (const status of overdueRent(u.leases, payments, today)) {
        const lease = u.leases.find((l) => l.id === status.leaseId)!;
        overdue.push({
          ...status,
          tenantName: lease.tenantName,
          unitName: u.name,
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
  return { month, today, totals: totalCashFlow(rows, month), rows, overdue, vacantUnits };
}
