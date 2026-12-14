import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, ConfirmButton } from "@/components/forms";
import { Empty, Loading, Money, Section } from "@/components/ui";
import { db } from "@/lib/db";
import { loadPrimeHistory, propertyMonthRow } from "@/lib/data/dashboard";
import { toMortgageTerms } from "@/lib/data/mappers";
import { getCurrentPortfolioId } from "@/lib/data/portfolio";
import { monthKeyOf, todayInTimeZone } from "@/lib/dates";
import { propertyMonthlyRent } from "@/lib/finance/rent";
import { sumCents } from "@/lib/money";
import { createProperty, deleteProperty } from "./actions";
import { PropertyFields } from "./property-fields";

export default function PropertiesPage() {
  return (
    <>
      <h1 className="page-title">Properties</h1>
      <Suspense fallback={<Loading />}>
        <PropertyList />
      </Suspense>
      <Section title="Add a property">
        <ActionForm action={createProperty} submitLabel="Add property">
          <PropertyFields />
        </ActionForm>
      </Section>
    </>
  );
}

async function PropertyList() {
  const portfolioId = await getCurrentPortfolioId();
  const today = todayInTimeZone();
  const month = monthKeyOf(today);
  const [properties, primeHistory] = await Promise.all([
    db.property.findMany({
      where: { portfolioId },
      orderBy: { name: "asc" },
      include: {
        units: { include: { vacancies: true, leases: { include: { rentPayments: true } } } },
        mortgages: { orderBy: { termEnd: "asc" } },
        expenses: true,
      },
    }),
    loadPrimeHistory(),
  ]);
  if (properties.length === 0) {
    return (
      <Section title="Your properties">
        <Empty>No properties yet. Add your first one below.</Empty>
      </Section>
    );
  }
  const rows = properties.map((p) => ({
    ...p,
    vacant: p.units.filter((u) => u.status === "vacant").length,
    rent: propertyMonthlyRent(p.units, month),
    lenders: [...new Set(p.mortgages.map((m) => m.lender))].join(", ") || "-",
    // This month's money out, from the same calculation as the dashboard.
    costs: propertyMonthRow(
      {
        propertyId: p.id,
        leases: p.units.flatMap((u) => u.leases),
        payments: p.units.flatMap((u) => u.leases.flatMap((l) => l.rentPayments)),
        mortgages: p.mortgages.map(toMortgageTerms),
        expenses: p.expenses,
        units: p.units,
      },
      month,
      primeHistory,
      today,
    ),
  }));
  const totalRent = sumCents(rows.map((p) => p.rent.cents));
  const totalCosts = sumCents(rows.map((p) => p.costs.moneyOutCents));
  const costsCell = (c: (typeof rows)[number]["costs"]) => (
    <>
      <Money cents={c.moneyOutCents} />
      <div className="text-xs text-slate-500">
        {c.error ? (
          <span className="text-red-700">expenses only; mortgage not calculated</span>
        ) : c.mortgageCents === 0 ? (
          <>expenses only (no mortgage payment)</>
        ) : (
          <>
            mortgage <Money cents={c.mortgageCents} /> + expenses <Money cents={c.expensesCents} />
          </>
        )}
      </div>
    </>
  );
  const rentCell = (rent: (typeof rows)[number]["rent"]) => (
    <>
      <Money cents={rent.cents} />
      {rent.kind === "market" && <div className="text-xs text-slate-500">market, none rented</div>}
    </>
  );
  const actions = (p: (typeof rows)[number]) => (
    <div className="flex justify-end gap-2">
      <Link className="btn-secondary !px-2 !py-1 !text-xs" href={`/properties/${p.id}`}>
        Open / edit
      </Link>
      <ConfirmButton
        action={deleteProperty}
        fields={{ id: p.id }}
        label="Delete"
        confirm={`Delete ${p.name} and ALL its units, leases, rent payments, mortgages and expenses? This can't be undone.`}
      />
    </div>
  );
  return (
    <Section title="Your properties">
      {/* Phones: one block per property */}
      <ul className="space-y-3 md:hidden">
        {rows.map((p) => (
          <li key={p.id} className="rounded-md border border-slate-200 p-3 text-sm">
            <Link
              href={`/properties/${p.id}`}
              className="font-medium text-emerald-700 hover:underline"
            >
              {p.name}
            </Link>
            <div className="text-slate-500">{p.address}</div>
            {p.notes && <div className="text-xs text-slate-500">{p.notes}</div>}
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
              <div>
                <dt className="text-xs text-slate-500">Units</dt>
                <dd>
                  {p.units.length}
                  {p.vacant > 0 && <span className="text-red-700"> ({p.vacant} vacant)</span>}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Rent / month</dt>
                <dd>{rentCell(p.rent)}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-slate-500">Costs this month</dt>
                <dd>{costsCell(p.costs)}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-slate-500">Lender</dt>
                <dd>{p.lenders}</dd>
              </div>
            </dl>
            <div className="mt-3">{actions(p)}</div>
          </li>
        ))}
        <li className="flex justify-between rounded-md bg-slate-50 p-3 text-sm font-medium">
          <span>Total</span>
          <span className="text-right">
            Rent <Money cents={totalRent} /> · Costs <Money cents={totalCosts} />
          </span>
        </li>
      </ul>

      {/* Wider screens: table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Address</th>
              <th className="num">Units</th>
              <th className="num">Vacant</th>
              <th className="num">Rent / month</th>
              <th className="num">Costs this month</th>
              <th>Lender</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td className="font-medium">
                  <Link href={`/properties/${p.id}`} className="text-emerald-700 hover:underline">
                    {p.name}
                  </Link>
                  {p.notes && <div className="text-xs font-normal text-slate-500">{p.notes}</div>}
                </td>
                <td>{p.address}</td>
                <td className="num">{p.units.length}</td>
                <td className="num">{p.vacant}</td>
                <td className="num">{rentCell(p.rent)}</td>
                <td className="num">{costsCell(p.costs)}</td>
                <td>{p.lenders}</td>
                <td>{actions(p)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-medium">
              <td colSpan={4}>Total</td>
              <td className="num">
                <Money cents={totalRent} />
              </td>
              <td className="num">
                <Money cents={totalCosts} />
              </td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </div>
    </Section>
  );
}
