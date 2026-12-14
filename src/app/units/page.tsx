import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, ConfirmButton } from "@/components/forms";
import { Badge, Empty, Loading, Money, Section } from "@/components/ui";
import { formatDate, monthKeyOf, todayInTimeZone } from "@/lib/dates";
import { db } from "@/lib/db";
import { propertyOptions } from "@/lib/data/options";
import { getCurrentPortfolioId } from "@/lib/data/portfolio";
import { leaseOwesRentFor } from "@/lib/finance/rent";
import { createUnit, deleteUnit, toggleUnitStatus } from "./actions";
import { UnitFields } from "./unit-fields";

export default function UnitsPage() {
  return (
    <>
      <h1 className="page-title">Units</h1>
      <Suspense fallback={<Loading />}>
        <UnitsContent />
      </Suspense>
    </>
  );
}

async function UnitsContent() {
  const portfolioId = await getCurrentPortfolioId();
  const today = todayInTimeZone();
  const [properties, propertyChoices] = await Promise.all([
    db.property.findMany({
      where: { portfolioId },
      orderBy: { name: "asc" },
      include: {
        units: {
          orderBy: { name: "asc" },
          include: { leases: true, vacancies: { where: { endDate: null } } },
        },
      },
    }),
    propertyOptions(portfolioId),
  ]);
  const thisMonth = monthKeyOf(today);

  return (
    <>
      {properties.length === 0 && <Empty>Add a property first, then its units.</Empty>}
      {properties.map((p) => (
        <Section
          key={p.id}
          title={p.name}
          actions={
            <Link className="text-sm text-emerald-700 underline" href={`/properties/${p.id}`}>
              Open property
            </Link>
          }
        >
          {p.units.length === 0 ? (
            <Empty>No units yet.</Empty>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Unit</th>
                  <th>Status</th>
                  <th>Current tenant</th>
                  <th className="num">Market rent</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {p.units.map((u) => {
                  const tenant = u.leases.find((l) => leaseOwesRentFor(l, thisMonth));
                  const openVacancy = u.vacancies[0];
                  return (
                    <tr key={u.id}>
                      <td className="font-medium">{u.name}</td>
                      <td>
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
                      </td>
                      <td>
                        {tenant ? tenant.tenantName : <span className="text-slate-400">-</span>}
                      </td>
                      <td className="num">
                        <Money cents={u.marketRentCents} />
                      </td>
                      <td>
                        <div className="flex justify-end gap-2">
                          <ConfirmButton
                            action={toggleUnitStatus}
                            fields={{ id: u.id }}
                            label={u.status === "vacant" ? "Mark occupied" : "Mark vacant"}
                            className="btn-secondary !px-2 !py-1 !text-xs"
                          />
                          <Link
                            className="btn-secondary !px-2 !py-1 !text-xs"
                            href={`/units/${u.id}/edit`}
                          >
                            Edit
                          </Link>
                          <ConfirmButton
                            action={deleteUnit}
                            fields={{ id: u.id }}
                            label="Delete"
                            confirm={`Delete ${p.name} - ${u.name} and its leases, rent payments and vacancy history?`}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Section>
      ))}
      <Section title="Add a unit">
        <p className="mb-3 text-xs text-slate-500">
          &quot;Mark vacant&quot; / &quot;Mark occupied&quot; change the status as of today. To use
          another date (or fix a wrong &quot;vacant since&quot;), tap Edit and set the status and
          &quot;As of&quot; date.
        </p>
        <ActionForm action={createUnit} submitLabel="Add unit">
          <UnitFields properties={propertyChoices} />
        </ActionForm>
      </Section>
    </>
  );
}
