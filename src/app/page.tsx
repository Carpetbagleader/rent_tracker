import Link from "next/link";
import { ExportLinks } from "@/components/export-links";
import { Suspense, type ReactNode } from "react";
import { renewalLabel } from "@/lib/finance/renewal";
import { Badge, Empty, Loading, Money, Section } from "@/components/ui";
import { formatDate, formatMonthKey, monthKeyOf, parseMonthKey, shiftMonthKey } from "@/lib/dates";
import { loadDashboard } from "@/lib/data/dashboard";

type SearchParams = Promise<{ month?: string }>;

export default function DashboardPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <h1 className="page-title">Dashboard</h1>
      <Suspense fallback={<Loading label="Crunching the numbers..." />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Dashboard({ searchParams }: { searchParams: SearchParams }) {
  const { month: requested } = await searchParams;
  // Validate the month from the URL; anything odd falls back to the current month.
  const data = await loadDashboard(requested && parseMonthKey(requested) ? requested : null);
  const { month, today, totals, rows, overdue, vacantUnits, renewals } = data;
  const isCurrent = month === monthKeyOf(today);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Link className="btn-secondary" href={`/?month=${shiftMonthKey(month, -1)}`}>
          &larr; Previous
        </Link>
        <h2 className="text-xl font-semibold">{formatMonthKey(month)}</h2>
        <Link className="btn-secondary" href={`/?month=${shiftMonthKey(month, 1)}`}>
          Next &rarr;
        </Link>
        {!isCurrent && (
          <Link className="text-sm text-emerald-700 underline" href="/">
            This month
          </Link>
        )}
        <span className="ml-auto text-xs text-slate-500">Today: {formatDate(today)} (Toronto)</span>
      </div>
      <div className="mb-4">
        <ExportLinks month={month} />
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Rent in">
          <Money cents={totals.rentReceivedCents} />
          <Sub>
            of <Money cents={totals.expectedRentCents} /> expected
          </Sub>
        </Kpi>
        <Kpi label="Money out">
          <Money cents={totals.moneyOutCents} />
          <Sub>
            <Money cents={totals.mortgageCents} /> mortgage + <Money cents={totals.expensesCents} />{" "}
            expenses
          </Sub>
        </Kpi>
        <Kpi label="Net cash flow">
          <Money cents={totals.netCents} colored />
          <Sub>rent received - mortgage - expenses</Sub>
        </Kpi>
        <Kpi label={isCurrent ? "Vacancy loss so far" : "Vacancy loss"}>
          <span className={totals.vacancyLossCents > 0 ? "text-red-700" : ""}>
            <Money cents={totals.vacancyLossCents} />
          </span>
          <Sub>market rent of empty units, by day</Sub>
        </Kpi>
      </div>

      <Section title="By property">
        {rows.length === 0 ? (
          <Empty>
            No properties yet.{" "}
            <Link href="/properties" className="underline">
              Add one
            </Link>{" "}
            to get started.
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Property</th>
                    <th className="num">Expected rent</th>
                    <th className="num">Received</th>
                    <th className="num">Not yet received</th>
                    <th className="num">Mortgage</th>
                    <th className="num">Expenses</th>
                    <th className="num">Net cash flow</th>
                    <th className="num">Vacancy loss</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.propertyId}>
                      <td className="font-medium">
                        <Link
                          href={`/properties/${r.propertyId}?month=${month}`}
                          className="text-emerald-700 hover:underline"
                        >
                          {r.propertyName}
                        </Link>
                        {r.error && (
                          <div className="text-xs font-normal text-red-700">
                            Mortgage not included: {r.error}
                          </div>
                        )}
                      </td>
                      <td className="num">
                        <Money cents={r.expectedRentCents} />
                      </td>
                      <td className="num">
                        <Money cents={r.rentReceivedCents} />
                      </td>
                      <td className="num">
                        {r.rentShortfallCents > 0 ? (
                          <span className="text-red-700">
                            <Money cents={r.rentShortfallCents} />
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="num">
                        <Money cents={r.mortgageCents} />
                      </td>
                      <td className="num">
                        <Money cents={r.expensesCents} />
                      </td>
                      <td className="num font-medium">
                        <Money cents={r.netCents} colored />
                      </td>
                      <td className="num">
                        <Money cents={r.vacancyLossCents} />
                      </td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <td>Total</td>
                    <td className="num">
                      <Money cents={totals.expectedRentCents} />
                    </td>
                    <td className="num">
                      <Money cents={totals.rentReceivedCents} />
                    </td>
                    <td className="num">
                      <Money cents={totals.rentShortfallCents} />
                    </td>
                    <td className="num">
                      <Money cents={totals.mortgageCents} />
                    </td>
                    <td className="num">
                      <Money cents={totals.expensesCents} />
                    </td>
                    <td className="num">
                      <Money cents={totals.netCents} colored />
                    </td>
                    <td className="num">
                      <Money cents={totals.vacancyLossCents} />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Section>

      {renewals.length > 0 && (
        <Section title="Mortgage renewals coming up">
          <ul className="space-y-1 text-sm">
            {renewals.map((r) => (
              <li key={r.mortgage.id}>
                <Badge tone={r.overdue ? "red" : "amber"}>{renewalLabel(r)}</Badge>{" "}
                <span className="font-medium">{r.propertyName}</span> - {r.mortgage.lender} (term
                ends {formatDate(r.mortgage.termEnd)}).{" "}
                <Link href="/mortgages" className="underline">
                  Review
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Overdue rent">
          {overdue.length === 0 ? (
            <Empty>Nothing overdue. Nice.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Tenant</th>
                    <th>For</th>
                    <th>Due</th>
                    <th className="num">Owing</th>
                  </tr>
                </thead>
                <tbody>
                  {overdue.map((o) => (
                    <tr key={`${o.leaseId}-${o.month}`}>
                      <td>
                        <div className="font-medium">{o.tenantName}</div>
                        <div className="text-xs text-slate-500">
                          {o.propertyName} - {o.unitName}
                        </div>
                      </td>
                      <td>
                        <Link
                          className="underline"
                          href={`/properties/${o.propertyId}?month=${o.month}`}
                        >
                          {formatMonthKey(o.month)}
                        </Link>
                      </td>
                      <td>{formatDate(o.dueDate)}</td>
                      <td className="num text-red-700">
                        <Money cents={o.outstandingCents} />
                        {o.paidCents > 0 && <div className="text-xs text-slate-500">partial</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <Section title="Vacancies">
          {vacantUnits.length === 0 ? (
            <Empty>No vacant units this month.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Unit</th>
                    <th className="num">Loss in {formatMonthKey(month)}</th>
                  </tr>
                </thead>
                <tbody>
                  {vacantUnits.map((u) => (
                    <tr key={u.id}>
                      <td>
                        {u.propertyName} - {u.name}
                      </td>
                      <td className="num">
                        <Money cents={u.lossCents} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-xs text-slate-500">
            <Badge>Tip</Badge> Mark a unit vacant or occupied on its property&apos;s page under{" "}
            <Link href="/properties" className="underline">
              Properties
            </Link>
            .
          </p>
        </Section>
      </div>
    </>
  );
}

function Kpi({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="card">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{children}</div>
    </div>
  );
}

function Sub({ children }: { children: ReactNode }) {
  return <div className="mt-1 text-xs font-normal text-slate-500">{children}</div>;
}
