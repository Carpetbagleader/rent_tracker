import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ActionForm, ConfirmButton, HiddenField } from "@/components/forms";
import { MortgageDetails } from "@/components/mortgage-details";
import { RentRow } from "@/components/rent-row";
import { Badge, Empty, Loading, Money, Section } from "@/components/ui";
import { EXPENSE_CATEGORY_LABELS, type ExpenseCategory } from "@/lib/constants";
import {
  formatDate,
  formatMonthKey,
  monthKeyOf,
  parseMonthKey,
  shiftMonthKey,
  todayInTimeZone,
  type MonthKey,
} from "@/lib/dates";
import { db } from "@/lib/db";
import { loadPrimeHistory, propertyMonthRow } from "@/lib/data/dashboard";
import { toMortgageTerms } from "@/lib/data/mappers";
import { requireAccess } from "@/lib/data/portfolio";
import { renewalReminders } from "@/lib/finance/renewal";
import { leaseOwesRentFor, propertyMonthlyRent, rentStatusFor } from "@/lib/finance/rent";
import { createExpense, deleteExpense, updateExpense } from "@/app/expenses/actions";
import { ExpenseFields } from "@/app/expenses/expense-fields";
import { createLease, deleteLease, updateLease } from "@/app/leases/actions";
import { LeaseFields, type LeaseDefaults } from "@/app/leases/lease-fields";
import { createMortgage, deleteMortgage, updateMortgage } from "@/app/mortgages/actions";
import { MortgageFields } from "@/app/mortgages/mortgage-fields";
import { createUnit, deleteUnit, toggleUnitStatus, updateUnit } from "@/app/units/actions";
import { UnitFields } from "@/app/units/unit-fields";
import { deleteProperty, updateProperty } from "../actions";
import { PropertyFields } from "../property-fields";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ month?: string }>;

/** How many expenses to list before pointing to the Expenses tab. */
const EXPENSES_SHOWN = 25;

export default function PropertyPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<Loading />}>
      <PropertyContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** A collapsed form: tap the summary to open it. Native <details>, so no extra JavaScript. */
function Drawer({
  label,
  children,
  primary = false,
}: {
  label: string;
  children: ReactNode;
  primary?: boolean;
}) {
  return (
    <details className="group/drawer mt-2">
      <summary
        className={`${primary ? "btn" : "btn-secondary !px-2 !py-1 !text-xs"} inline-block cursor-pointer list-none select-none`}
      >
        {label}
      </summary>
      <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3">{children}</div>
    </details>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="text-base">{children}</dd>
    </div>
  );
}

async function PropertyContent({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const [{ id }, { month: requested }] = await Promise.all([params, searchParams]);
  const access = await requireAccess("viewer");
  const canEdit = access.role !== "viewer";
  const today = todayInTimeZone();
  const month: MonthKey = requested && parseMonthKey(requested) ? requested : monthKeyOf(today);

  const [property, primeHistory] = await Promise.all([
    db.property.findFirst({
      where: { id, portfolioId: access.portfolioId },
      include: {
        mortgages: { orderBy: { termEnd: "asc" } },
        expenses: { orderBy: [{ recurring: "desc" }, { date: "desc" }], include: { unit: true } },
        units: {
          orderBy: { name: "asc" },
          include: {
            vacancies: true,
            leases: { orderBy: { startDate: "desc" }, include: { rentPayments: true } },
          },
        },
      },
    }),
    loadPrimeHistory(),
  ]);
  if (!property) notFound();

  const here = `/properties/${property.id}${requested ? `?month=${month}` : ""}`;
  const leases = property.units.flatMap((u) => u.leases.map((l) => ({ ...l, unit: u })));
  const payments = leases.flatMap((l) => l.rentPayments);
  const cash = propertyMonthRow(
    {
      propertyId: property.id,
      leases,
      payments,
      mortgages: property.mortgages.map(toMortgageTerms),
      expenses: property.expenses,
      units: property.units,
    },
    month,
    primeHistory,
    today,
  );
  const renewals = new Map(
    renewalReminders(property.mortgages, today).map((r) => [r.mortgage.id, r]),
  );
  const unitChoices = property.units.map((u) => ({ value: u.id, label: u.name }));
  const thisMonth = monthKeyOf(today);
  const backTo = <HiddenField name="returnTo" value={here} />;

  return (
    <>
      <div className="mb-4">
        <Link href="/properties" className="text-sm text-slate-500 hover:text-slate-800">
          &larr; All properties
        </Link>
        <h1 className="page-title !mb-0">{property.name}</h1>
        <p className="text-sm text-slate-500">{property.address}</p>
      </div>

      {/* 1. Details */}
      <Section title="Details">
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <Stat label="Name">{property.name}</Stat>
          <Stat label="Address">{property.address}</Stat>
          {property.notes && <Stat label="Notes">{property.notes}</Stat>}
        </dl>
        {canEdit && (
          <Drawer label="Edit details">
            <ActionForm
              action={updateProperty}
              submitLabel="Save details"
              className="grid gap-3 sm:grid-cols-2"
            >
              <HiddenField name="id" value={property.id} />
              {backTo}
              <PropertyFields defaults={property} />
            </ActionForm>
          </Drawer>
        )}
      </Section>

      {/* 2. This month */}
      <Section
        title={formatMonthKey(month)}
        actions={
          <div className="flex items-center gap-2 text-sm">
            <Link
              className="btn-secondary !px-2 !py-1 !text-xs"
              href={`/properties/${property.id}?month=${shiftMonthKey(month, -1)}`}
            >
              &larr;
            </Link>
            {month !== thisMonth && (
              <Link
                className="text-xs text-emerald-700 underline"
                href={`/properties/${property.id}`}
              >
                This month
              </Link>
            )}
            <Link
              className="btn-secondary !px-2 !py-1 !text-xs"
              href={`/properties/${property.id}?month=${shiftMonthKey(month, 1)}`}
            >
              &rarr;
            </Link>
          </div>
        }
      >
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Rent expected">
            <Money cents={cash.expectedRentCents} />
          </Stat>
          <Stat label="Rent received">
            <Money cents={cash.rentReceivedCents} />
          </Stat>
          <Stat label="Mortgage">
            <Money cents={cash.mortgageCents} />
          </Stat>
          <Stat label="Expenses">
            <Money cents={cash.expensesCents} />
          </Stat>
          <Stat label="Net">
            <Money cents={cash.netCents} colored />
          </Stat>
          <Stat label="Vacancy loss">
            <Money cents={cash.vacancyLossCents} />
          </Stat>
        </dl>
        {cash.error && (
          <p className="mt-2 text-sm text-red-700">Mortgage not included: {cash.error}</p>
        )}
      </Section>

      {/* 3. One card per unit: status, tenant, rent, other leases */}
      {property.units.length === 0 && (
        <Section title="Units">
          <Empty>No units yet. Add one below.</Empty>
        </Section>
      )}
      {property.units.map((u) => {
        const openVacancy = u.vacancies.find((v) => v.endDate === null);
        const current = u.leases.find((l) => leaseOwesRentFor(l, month));
        const others = u.leases.filter((l) => l !== current);
        const unitRent = propertyMonthlyRent([u], month);
        const unitRentRows = u.leases
          .map((lease) => ({ lease, status: rentStatusFor(lease, payments, month, today) }))
          .filter((r) => r.status !== null);
        return (
          <Section
            key={u.id}
            title={u.name}
            actions={
              u.status === "vacant" ? (
                <Badge tone="red">
                  Vacant{openVacancy ? ` since ${formatDate(openVacancy.startDate)}` : ""}
                </Badge>
              ) : (
                <Badge tone="green">Occupied</Badge>
              )
            }
          >
            <p className="text-sm">
              {unitRent.kind === "leased" ? "Rent" : "Market rent"}{" "}
              <span className="font-medium">
                <Money cents={unitRent.cents} />
              </span>{" "}
              / month
            </p>

            {/* Tenant */}
            <h3 className="mt-4 text-sm font-semibold text-slate-700">Tenant</h3>
            {current ? (
              <LeaseItem
                lease={current}
                unitChoices={unitChoices}
                canEdit={canEdit}
                backTo={backTo}
              />
            ) : (
              <>
                <p className="text-sm text-slate-500">No tenant for {formatMonthKey(month)}.</p>
                {canEdit && (
                  <Drawer label="+ Add lease">
                    <ActionForm action={createLease} submitLabel="Add lease">
                      <LeaseFields units={[]} fixedUnitId={u.id} />
                    </ActionForm>
                  </Drawer>
                )}
              </>
            )}

            {/* Rent */}
            <h3 className="mt-4 mb-2 text-sm font-semibold text-slate-700">
              Rent for {formatMonthKey(month)}
            </h3>
            {unitRentRows.length === 0 ? (
              <p className="text-sm text-slate-500">No rent owed this month.</p>
            ) : (
              <div className="space-y-3">
                {unitRentRows.map(({ lease, status }) => (
                  <RentRow
                    key={lease.id}
                    lease={{
                      ...lease,
                      rentPayments: lease.rentPayments.filter((p) => p.period === month),
                    }}
                    place={u.name}
                    status={status!}
                    month={month}
                    today={today}
                    canEdit={canEdit}
                  />
                ))}
              </div>
            )}

            {/* Other leases */}
            {(others.length > 0 || (current && canEdit)) && (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-semibold text-slate-700 select-none">
                  Past and future leases ({others.length})
                </summary>
                <ul className="mt-2 divide-y divide-slate-100">
                  {others.map((l) => (
                    <li key={l.id} className="py-2">
                      <LeaseItem
                        lease={l}
                        unitChoices={unitChoices}
                        canEdit={canEdit}
                        backTo={backTo}
                      />
                    </li>
                  ))}
                </ul>
                {canEdit && (
                  <Drawer label="+ Add another lease">
                    <ActionForm action={createLease} submitLabel="Add lease">
                      <LeaseFields units={[]} fixedUnitId={u.id} />
                    </ActionForm>
                  </Drawer>
                )}
              </details>
            )}

            {/* Unit actions */}
            {canEdit && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap gap-2">
                  <ConfirmButton
                    action={toggleUnitStatus}
                    fields={{ id: u.id }}
                    label={u.status === "vacant" ? "Mark occupied today" : "Mark vacant today"}
                    className="btn-secondary !px-2 !py-1 !text-xs"
                  />
                  <ConfirmButton
                    action={deleteUnit}
                    fields={{ id: u.id }}
                    label="Delete unit"
                    className="btn-danger !px-2 !py-1 !text-xs"
                    confirm={`Delete ${u.name} and its leases, rent payments and vacancy history?`}
                  />
                </div>
                <Drawer label="Edit unit">
                  <ActionForm action={updateUnit} submitLabel="Save unit">
                    <HiddenField name="id" value={u.id} />
                    {backTo}
                    <UnitFields
                      properties={[]}
                      fixedPropertyId={property.id}
                      defaults={{ ...u, vacantSince: openVacancy?.startDate ?? null }}
                    />
                  </ActionForm>
                </Drawer>
              </div>
            )}
          </Section>
        );
      })}

      {/* 4. Add unit */}
      {canEdit && (
        <Section title="Add a unit">
          <Drawer label="+ Add unit" primary>
            <ActionForm action={createUnit} submitLabel="Add unit">
              <UnitFields properties={[]} fixedPropertyId={property.id} />
            </ActionForm>
          </Drawer>
        </Section>
      )}

      {/* 5. Mortgages */}
      <Section title={`Mortgages (${property.mortgages.length})`}>
        {property.mortgages.length === 0 && <Empty>No mortgage on this property.</Empty>}
        <div className="space-y-4">
          {property.mortgages.map((m) => (
            <div key={m.id} className="rounded-md border border-slate-200 p-3">
              <div className="mb-2 flex items-center gap-2">
                <h3 className="font-medium">{m.lender}</h3>
                {canEdit && (
                  <span className="ml-auto">
                    <ConfirmButton
                      action={deleteMortgage}
                      fields={{ id: m.id }}
                      label="Delete"
                      className="btn-danger !px-2 !py-1 !text-xs"
                      confirm={`Delete the ${m.lender} mortgage on ${property.name}?`}
                    />
                  </span>
                )}
              </div>
              <MortgageDetails
                mortgage={m}
                primeHistory={primeHistory}
                today={today}
                renewal={renewals.get(m.id)}
              />
              {canEdit && (
                <Drawer label="Edit mortgage">
                  <ActionForm action={updateMortgage} submitLabel="Save mortgage">
                    <HiddenField name="id" value={m.id} />
                    {backTo}
                    <MortgageFields properties={[]} fixedPropertyId={property.id} defaults={m} />
                  </ActionForm>
                </Drawer>
              )}
            </div>
          ))}
        </div>
        {canEdit && (
          <Drawer label="+ Add mortgage" primary>
            <ActionForm action={createMortgage} submitLabel="Add mortgage">
              <MortgageFields properties={[]} fixedPropertyId={property.id} />
            </ActionForm>
          </Drawer>
        )}
      </Section>

      {/* 6. Expenses */}
      <Section title={`Expenses (${property.expenses.length})`}>
        {property.expenses.length === 0 && <Empty>No expenses yet.</Empty>}
        <ul className="divide-y divide-slate-100">
          {property.expenses.slice(0, EXPENSES_SHOWN).map((e) => (
            <li key={e.id} className="py-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span>{formatDate(e.date)}</span>
                <span className="font-medium">
                  {EXPENSE_CATEGORY_LABELS[e.category as ExpenseCategory] ?? e.category}
                </span>
                {e.description && <span className="text-slate-500">{e.description}</span>}
                {e.unit && <span className="text-slate-500">{e.unit.name}</span>}
                <Money cents={e.amountCents} />
                {e.recurring && <Badge>Monthly</Badge>}
                {canEdit && (
                  <span className="ml-auto">
                    <ConfirmButton
                      action={deleteExpense}
                      fields={{ id: e.id }}
                      label="Delete"
                      className="btn-danger !px-2 !py-1 !text-xs"
                      confirm="Delete this expense?"
                    />
                  </span>
                )}
              </div>
              {canEdit && (
                <Drawer label="Edit expense">
                  <ActionForm action={updateExpense} submitLabel="Save expense">
                    <HiddenField name="id" value={e.id} />
                    {backTo}
                    <ExpenseFields
                      properties={[]}
                      units={unitChoices}
                      fixedPropertyId={property.id}
                      defaults={e}
                    />
                  </ActionForm>
                </Drawer>
              )}
            </li>
          ))}
        </ul>
        {property.expenses.length > EXPENSES_SHOWN && (
          <p className="mt-2 text-sm">
            <Link href="/expenses" className="text-emerald-700 underline">
              See all {property.expenses.length} on the Expenses tab
            </Link>
          </p>
        )}
        {canEdit && (
          <Drawer label="+ Add expense" primary>
            <ActionForm action={createExpense} submitLabel="Add expense">
              <ExpenseFields properties={[]} units={unitChoices} fixedPropertyId={property.id} />
            </ActionForm>
          </Drawer>
        )}
      </Section>

      {/* 7. Delete */}
      {canEdit && (
        <Section title="Delete property">
          <p className="mb-3 text-sm text-slate-500">
            Removes {property.name} and all its units, leases, rent payments, mortgages and
            expenses.
          </p>
          <ConfirmButton
            action={deleteProperty}
            fields={{ id: property.id, returnTo: "/properties" }}
            label={`Delete ${property.name}`}
            confirm={`Delete ${property.name} and ALL its units, leases, rent payments, mortgages and expenses? This can't be undone.`}
          />
        </Section>
      )}
    </>
  );
}

/** One lease: tenant, rent, dates, with Edit and Delete. */
function LeaseItem({
  lease: l,
  unitChoices,
  canEdit,
  backTo,
}: {
  lease: LeaseDefaults & { id: string };
  unitChoices: { value: string; label: string }[];
  canEdit: boolean;
  backTo: ReactNode;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="font-medium">{l.tenantName}</span>
        <span>
          <Money cents={l.rentCents} /> / month, due day {l.dueDay}
        </span>
        <span className="text-slate-500">
          {formatDate(l.startDate)} - {l.endDate ? formatDate(l.endDate) : "month-to-month"}
        </span>
        {canEdit && (
          <span className="ml-auto">
            <ConfirmButton
              action={deleteLease}
              fields={{ id: l.id }}
              label="Delete"
              className="btn-danger !px-2 !py-1 !text-xs"
              confirm={`Delete ${l.tenantName}'s lease and its rent payments?`}
            />
          </span>
        )}
      </div>
      {(l.tenantEmail || l.tenantPhone) && (
        <div className="text-xs text-slate-500">
          {[l.tenantEmail, l.tenantPhone].filter(Boolean).join(" · ")}
        </div>
      )}
      {l.rentTrackedFrom && (
        <div className="text-xs text-slate-500">
          Rent tracked from {formatDate(l.rentTrackedFrom)}; earlier months count as paid.
        </div>
      )}
      {canEdit && (
        <Drawer label="Edit lease">
          <ActionForm action={updateLease} submitLabel="Save lease">
            <HiddenField name="id" value={l.id} />
            {backTo}
            <LeaseFields units={unitChoices} defaults={l} />
          </ActionForm>
        </Drawer>
      )}
    </div>
  );
}
