import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ActionForm, ConfirmButton, HiddenField } from "@/components/forms";
import { ExportLinks } from "@/components/export-links";
import { MortgageDetails } from "@/components/mortgage-details";
import { RentRow } from "@/components/rent-row";
import { Badge, Drawer, Empty, Fact, Loading, Money, Section, SubHeading } from "@/components/ui";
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
import { rentBadge } from "@/lib/rent-badge";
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

  const jumps = [
    ["details", "Details"],
    ["month", formatMonthKey(month)],
    ["units", `Units (${property.units.length})`],
    ["mortgages", "Mortgages"],
    ["expenses", "Expenses"],
  ] as const;

  return (
    <>
      <div className="mb-3">
        <Link href="/properties" className="text-sm text-slate-500 hover:text-slate-800">
          &larr; All properties
        </Link>
        <h1 className="page-title !mb-0">{property.name}</h1>
        <p className="text-sm text-slate-500">{property.address}</p>
      </div>

      {/* Jump bar */}
      <nav className="mb-5 flex flex-wrap gap-2 text-sm">
        {jumps.map(([anchor, label]) => (
          <a
            key={anchor}
            href={`#${anchor}`}
            className="rounded-full border border-slate-200 bg-white px-3 py-1 text-slate-700 hover:border-emerald-500 hover:text-emerald-700"
          >
            {label}
          </a>
        ))}
      </nav>

      {/* Details */}
      <Section id="details" title="Details">
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          <Fact label="Name">{property.name}</Fact>
          <Fact label="Address">{property.address}</Fact>
          {property.notes && <Fact label="Notes">{property.notes}</Fact>}
        </dl>
        {canEdit && (
          <Toolbar>
            <Drawer label="Edit details" className={DRAWER_IN_TOOLBAR}>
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
          </Toolbar>
        )}
      </Section>

      {/* The month's numbers */}
      <Section
        id="month"
        title={formatMonthKey(month)}
        actions={
          <div className="flex items-center gap-2 text-sm">
            <Link
              className="btn-secondary !px-2 !py-1 !text-xs"
              href={`/properties/${property.id}?month=${shiftMonthKey(month, -1)}#month`}
            >
              &larr;
            </Link>
            {month !== thisMonth && (
              <Link
                className="text-xs text-emerald-700 underline"
                href={`/properties/${property.id}#month`}
              >
                This month
              </Link>
            )}
            <Link
              className="btn-secondary !px-2 !py-1 !text-xs"
              href={`/properties/${property.id}?month=${shiftMonthKey(month, 1)}#month`}
            >
              &rarr;
            </Link>
          </div>
        }
      >
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
          <Fact label="Rent expected">
            <Money cents={cash.expectedRentCents} />
          </Fact>
          <Fact label="Rent received">
            <Money cents={cash.rentReceivedCents} />
          </Fact>
          <Fact label="Mortgage">
            <Money cents={cash.mortgageCents} />
          </Fact>
          <Fact label="Expenses">
            <Money cents={cash.expensesCents} />
          </Fact>
          <Fact label="Net">
            <span className="font-semibold">
              <Money cents={cash.netCents} colored />
            </span>
          </Fact>
          <Fact label="Vacancy loss">
            <Money cents={cash.vacancyLossCents} />
          </Fact>
        </dl>
        {cash.error && (
          <p className="mt-2 text-sm text-red-700">Mortgage not included: {cash.error}</p>
        )}
        <div className="mt-4 border-t border-slate-100 pt-3">
          <ExportLinks month={month} propertyId={property.id} />
        </div>
      </Section>

      {/* Units: one card each */}
      <div id="units" className="scroll-mt-4">
        {property.units.length === 0 && (
          <Section title="Units">
            <Empty>No units yet. Add one below.</Empty>
          </Section>
        )}
        {property.units.map((u) => {
          const openVacancy = u.vacancies.find((v) => v.endDate === null);
          const current = u.leases.find((l) => leaseOwesRentFor(l, month));
          const history = u.leases.filter((l) => l !== current);
          const unitRent = propertyMonthlyRent([u], month);
          const rentRows = u.leases
            .map((lease) => ({ lease, status: rentStatusFor(lease, payments, month, today) }))
            .filter((r) => r.status !== null);
          const currentStatus = rentRows.find((r) => r.lease === current)?.status ?? null;
          const badge = currentStatus ? rentBadge(currentStatus) : null;
          return (
            <Section key={u.id} title={u.name}>
              {/* 1. Summary: status, tenant, rent, this month, lease, with lease buttons */}
              <div className="rounded-md bg-slate-50 p-3">
                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Fact label="Status">
                    {u.status === "vacant" ? (
                      <>
                        <Badge tone="red">Vacant</Badge>
                        {openVacancy && (
                          <div className="text-xs text-slate-500">
                            since {formatDate(openVacancy.startDate)}
                          </div>
                        )}
                      </>
                    ) : (
                      <Badge tone="green">Occupied</Badge>
                    )}
                  </Fact>
                  <Fact label="Tenant">
                    {current ? (
                      <>
                        <span className="font-medium">{current.tenantName}</span>
                        {current.tenantEmail && (
                          <div className="text-xs break-all text-slate-500">
                            {current.tenantEmail}
                          </div>
                        )}
                        {current.tenantPhone && (
                          <div className="text-xs text-slate-500">{current.tenantPhone}</div>
                        )}
                      </>
                    ) : (
                      <span className="text-slate-500">No tenant</span>
                    )}
                  </Fact>
                  <Fact label="Rent / month">
                    <Money cents={unitRent.cents} />
                    <div className="text-xs text-slate-500">
                      {current ? `due day ${current.dueDay}` : "asking rent"}
                    </div>
                  </Fact>
                  <Fact label={formatMonthKey(month)}>
                    {badge && currentStatus ? (
                      <>
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                        {currentStatus.outstandingCents > 0 && (
                          <div className="text-xs text-slate-500">
                            <Money cents={currentStatus.outstandingCents} /> owing
                          </div>
                        )}
                      </>
                    ) : (
                      <span className="text-slate-500">Nothing owed</span>
                    )}
                  </Fact>
                  {current && (
                    <Fact label="Lease" className="col-span-2 sm:col-span-4">
                      {formatDate(current.startDate)} -{" "}
                      {current.endDate ? formatDate(current.endDate) : "month-to-month"}
                      {current.rentTrackedFrom && (
                        <div className="text-xs text-slate-500">
                          Rent tracked from {formatDate(current.rentTrackedFrom)}; earlier months
                          count as paid.
                        </div>
                      )}
                    </Fact>
                  )}
                </dl>
                {canEdit &&
                  (current ? (
                    <LeaseActions lease={current} unitChoices={unitChoices} backTo={backTo} />
                  ) : (
                    <Drawer label="+ Add lease" className="mt-3">
                      <ActionForm action={createLease} submitLabel="Add lease">
                        <LeaseFields
                          units={[]}
                          fixedUnitId={u.id}
                          defaultRentCents={u.marketRentCents}
                        />
                      </ActionForm>
                    </Drawer>
                  ))}
              </div>

              {/* 2. Rent */}
              {rentRows.length > 0 && (
                <div className="mt-5">
                  <SubHeading>Rent for {formatMonthKey(month)}</SubHeading>
                  <div className="space-y-3">
                    {rentRows.map(({ lease, status }) => (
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
                </div>
              )}

              {/* 3. Lease history */}
              {history.length > 0 && (
                <details className="mt-5">
                  <summary className="cursor-pointer select-none">
                    <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                      Lease history ({history.length})
                    </span>
                  </summary>
                  <div className="mt-2 space-y-2">
                    {history.map((l) => (
                      <LeasePanel
                        key={l.id}
                        lease={l}
                        unitChoices={unitChoices}
                        canEdit={canEdit}
                        backTo={backTo}
                      />
                    ))}
                  </div>
                </details>
              )}

              {/* 4. Unit toolbar */}
              {canEdit && (
                <Toolbar
                  right={
                    <>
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
                    </>
                  }
                >
                  <Drawer label="Edit unit" className={DRAWER_IN_TOOLBAR}>
                    <ActionForm action={updateUnit} submitLabel="Save unit">
                      <HiddenField name="id" value={u.id} />
                      {backTo}
                      <UnitFields
                        properties={[]}
                        fixedPropertyId={property.id}
                        rentFromLease={!!current}
                        defaults={{ ...u, vacantSince: openVacancy?.startDate ?? null }}
                      />
                    </ActionForm>
                  </Drawer>
                  {current && (
                    <Drawer label="+ Add another lease" className={DRAWER_IN_TOOLBAR}>
                      <ActionForm action={createLease} submitLabel="Add lease">
                        <LeaseFields
                          units={[]}
                          fixedUnitId={u.id}
                          defaultRentCents={u.marketRentCents}
                        />
                      </ActionForm>
                    </Drawer>
                  )}
                </Toolbar>
              )}
            </Section>
          );
        })}

        {canEdit && (
          <Section title="Add a unit">
            <Drawer label="+ Add unit" primary className="">
              <ActionForm action={createUnit} submitLabel="Add unit">
                <UnitFields properties={[]} fixedPropertyId={property.id} />
              </ActionForm>
            </Drawer>
          </Section>
        )}
      </div>

      {/* Mortgages */}
      <Section id="mortgages" title={`Mortgages (${property.mortgages.length})`}>
        {property.mortgages.length === 0 && <Empty>No mortgage on this property.</Empty>}
        <div className="space-y-4">
          {property.mortgages.map((m) => (
            <div key={m.id} className="rounded-md border border-slate-200 p-3">
              <h3 className="mb-2 font-medium">{m.lender}</h3>
              <MortgageDetails
                mortgage={m}
                primeHistory={primeHistory}
                today={today}
                renewal={renewals.get(m.id)}
              />
              {canEdit && (
                <Toolbar
                  right={
                    <ConfirmButton
                      action={deleteMortgage}
                      fields={{ id: m.id }}
                      label="Delete"
                      className="btn-danger !px-2 !py-1 !text-xs"
                      confirm={`Delete the ${m.lender} mortgage on ${property.name}?`}
                    />
                  }
                >
                  <Drawer label="Edit mortgage" className={DRAWER_IN_TOOLBAR}>
                    <ActionForm action={updateMortgage} submitLabel="Save mortgage">
                      <HiddenField name="id" value={m.id} />
                      {backTo}
                      <MortgageFields properties={[]} fixedPropertyId={property.id} defaults={m} />
                    </ActionForm>
                  </Drawer>
                </Toolbar>
              )}
            </div>
          ))}
        </div>
        {canEdit && (
          <Drawer label="+ Add mortgage" primary className="mt-4">
            <ActionForm action={createMortgage} submitLabel="Add mortgage">
              <MortgageFields properties={[]} fixedPropertyId={property.id} />
            </ActionForm>
          </Drawer>
        )}
      </Section>

      {/* Expenses */}
      <Section id="expenses" title={`Expenses (${property.expenses.length})`}>
        {property.expenses.length === 0 && <Empty>No expenses yet.</Empty>}
        <ul className="space-y-2">
          {property.expenses.slice(0, EXPENSES_SHOWN).map((e) => (
            <li key={e.id} className="rounded-md border border-slate-200 p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
                <span className="font-medium">
                  {EXPENSE_CATEGORY_LABELS[e.category as ExpenseCategory] ?? e.category}
                  {e.recurring && (
                    <span className="ml-2">
                      <Badge>Monthly</Badge>
                    </span>
                  )}
                </span>
                <span className="font-medium">
                  <Money cents={e.amountCents} />
                </span>
              </div>
              <div className="text-xs text-slate-500">
                {[formatDate(e.date), e.description, e.unit?.name].filter(Boolean).join(" · ")}
              </div>
              {canEdit && (
                <Toolbar
                  right={
                    <ConfirmButton
                      action={deleteExpense}
                      fields={{ id: e.id }}
                      label="Delete"
                      className="btn-danger !px-2 !py-1 !text-xs"
                      confirm="Delete this expense?"
                    />
                  }
                >
                  <Drawer label="Edit expense" className={DRAWER_IN_TOOLBAR}>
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
                </Toolbar>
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
          <Drawer label="+ Add expense" primary className="mt-4">
            <ActionForm action={createExpense} submitLabel="Add expense">
              <ExpenseFields properties={[]} units={unitChoices} fixedPropertyId={property.id} />
            </ActionForm>
          </Drawer>
        )}
      </Section>

      {/* Delete */}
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

/** A drawer inside a toolbar: takes the full width when open so its form isn't squeezed. */
const DRAWER_IN_TOOLBAR = "open:basis-full";

/**
 * The button row at the bottom of a card: edit drawers on the left, quick actions and Delete
 * on the right.
 */
function Toolbar({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mt-4 flex flex-wrap items-start gap-2 border-t border-slate-100 pt-3">
      {children}
      {right && <div className="ml-auto flex flex-wrap gap-2">{right}</div>}
    </div>
  );
}

/** One lease as a bordered panel: tenant, contact, rent, dates, then Edit / Delete. */
function LeasePanel({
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
    <div className="rounded-md border border-slate-200 p-3">
      <div className="font-medium">{l.tenantName}</div>
      {(l.tenantEmail || l.tenantPhone) && (
        <div className="text-xs text-slate-500">
          {[l.tenantEmail, l.tenantPhone].filter(Boolean).join(" · ")}
        </div>
      )}
      <dl className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Fact label="Rent">
          <Money cents={l.rentCents} /> / month
        </Fact>
        <Fact label="Due">Day {l.dueDay}</Fact>
        <Fact label="Lease" className="col-span-2 sm:col-span-1">
          {formatDate(l.startDate)} - {l.endDate ? formatDate(l.endDate) : "month-to-month"}
        </Fact>
      </dl>
      {l.rentTrackedFrom && (
        <p className="mt-2 text-xs text-slate-500">
          Rent tracked from {formatDate(l.rentTrackedFrom)}; earlier months count as paid.
        </p>
      )}
      {canEdit && <LeaseActions lease={l} unitChoices={unitChoices} backTo={backTo} />}
    </div>
  );
}

/** Edit lease (left) and Delete lease (right), as a toolbar row. */
function LeaseActions({
  lease: l,
  unitChoices,
  backTo,
}: {
  lease: LeaseDefaults & { id: string };
  unitChoices: { value: string; label: string }[];
  backTo: ReactNode;
}) {
  return (
    <Toolbar
      right={
        <ConfirmButton
          action={deleteLease}
          fields={{ id: l.id }}
          label="Delete lease"
          className="btn-danger !px-2 !py-1 !text-xs"
          confirm={`Delete ${l.tenantName}'s lease and its rent payments?`}
        />
      }
    >
      <Drawer label="Edit lease" className={DRAWER_IN_TOOLBAR}>
        <ActionForm action={updateLease} submitLabel="Save lease">
          <HiddenField name="id" value={l.id} />
          {backTo}
          <LeaseFields units={unitChoices} defaults={l} />
        </ActionForm>
      </Drawer>
    </Toolbar>
  );
}
