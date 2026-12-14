// Download a month or a year as an Excel file, for the whole portfolio or one property.
//   /export?month=2026-12            /export?year=2026
//   /export?month=2026-12&property=<id>
import { NextResponse, type NextRequest } from "next/server";
import { formatMonthKey, parseMonthKey, todayInTimeZone } from "@/lib/dates";
import { db } from "@/lib/db";
import { loadPrimeHistory } from "@/lib/data/dashboard";
import { toMortgageTerms } from "@/lib/data/mappers";
import { getAccess } from "@/lib/data/portfolio";
import { buildReport, exportMonths, type ReportProperty } from "@/lib/export/report";
import { reportToXlsx } from "@/lib/export/xlsx";

export async function GET(request: NextRequest) {
  const access = await getAccess();
  if (access === "signed_out") return new NextResponse("Sign in first.", { status: 401 });
  if (access === "no_access") return new NextResponse("No access.", { status: 403 });

  const params = request.nextUrl.searchParams;
  const month = params.get("month");
  const year = params.get("year");
  let period: { month: string } | { year: number };
  let periodLabel: string;
  if (month && parseMonthKey(month)) {
    period = { month };
    periodLabel = formatMonthKey(month);
  } else if (year && /^\d{4}$/.test(year) && +year >= 2000 && +year <= 2100) {
    period = { year: Number(year) };
    periodLabel = year;
  } else {
    return new NextResponse("Pass ?month=YYYY-MM or ?year=YYYY.", { status: 400 });
  }

  const propertyId = params.get("property");
  const [rows, primeHistory] = await Promise.all([
    db.property.findMany({
      where: { portfolioId: access.portfolioId, ...(propertyId ? { id: propertyId } : {}) },
      orderBy: { name: "asc" },
      include: {
        mortgages: { orderBy: { termEnd: "asc" } },
        expenses: { include: { unit: { select: { name: true } } } },
        units: {
          orderBy: { name: "asc" },
          include: { vacancies: true, leases: { include: { rentPayments: true } } },
        },
      },
    }),
    loadPrimeHistory(),
  ]);
  if (propertyId && rows.length === 0) {
    return new NextResponse("Property not found.", { status: 404 });
  }

  const properties: ReportProperty[] = rows.map((p) => ({
    id: p.id,
    name: p.name,
    units: p.units,
    mortgages: p.mortgages.map((m) => ({ lender: m.lender, terms: toMortgageTerms(m) })),
    expenses: p.expenses.map((e) => ({ ...e, unitName: e.unit?.name ?? null })),
  }));

  const report = buildReport(properties, exportMonths(period), primeHistory, todayInTimeZone());
  const scope = propertyId ? rows[0].name : "All properties";
  const file = await reportToXlsx(report, `Rental Tracker - ${scope} - ${periodLabel}`);
  const key = "month" in period ? period.month : String(period.year);
  const filename = `rental-tracker_${slug(scope)}_${key}.xlsx`;

  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "export"
  );
}
