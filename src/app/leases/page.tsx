import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, ConfirmButton } from "@/components/forms";
import { Badge, Empty, Loading, Money, Section } from "@/components/ui";
import { formatDate, monthKeyOf, todayInTimeZone } from "@/lib/dates";
import { db } from "@/lib/db";
import { unitOptions } from "@/lib/data/options";
import { getCurrentPortfolioId } from "@/lib/data/portfolio";
import { leaseOwesRentFor } from "@/lib/finance/rent";
import { createLease, deleteLease } from "./actions";
import { LeaseFields } from "./lease-fields";

export default function LeasesPage() {
  return (
    <>
      <h1 className="page-title">Leases</h1>
      <Suspense fallback={<Loading />}>
        <LeasesContent />
      </Suspense>
    </>
  );
}

function leaseState(lease: { startDate: Date; endDate: Date | null }, today: Date) {
  if (lease.startDate.getTime() > today.getTime())
    return { label: "Upcoming", tone: "amber" as const };
  if (lease.endDate && lease.endDate.getTime() < today.getTime()) {
    return { label: "Ended", tone: "slate" as const };
  }
  return { label: "Active", tone: "green" as const };
}

async function LeasesContent() {
  const portfolioId = await getCurrentPortfolioId();
  const today = todayInTimeZone();
  const [leases, units] = await Promise.all([
    db.lease.findMany({
      where: { unit: { property: { portfolioId } } },
      include: { unit: { include: { property: true } } },
      orderBy: [{ unit: { property: { name: "asc" } } }, { startDate: "desc" }],
    }),
    unitOptions(portfolioId),
  ]);
  const thisMonth = monthKeyOf(today);

  return (
    <>
      <Section title="All leases">
        {leases.length === 0 ? (
          <Empty>No leases yet. Add one below so rent can be tracked.</Empty>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Unit</th>
                <th>Tenant</th>
                <th className="num">Rent</th>
                <th>Due</th>
                <th>Term</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {leases.map((l) => {
                const state = leaseState(l, today);
                return (
                  <tr key={l.id}>
                    <td>
                      {l.unit.property.name} - {l.unit.name}
                    </td>
                    <td>
                      <div className="font-medium">{l.tenantName}</div>
                      <div className="text-xs text-slate-500">
                        {[l.tenantEmail, l.tenantPhone].filter(Boolean).join(" / ")}
                      </div>
                    </td>
                    <td className="num">
                      <Money cents={l.rentCents} />
                    </td>
                    <td>Day {l.dueDay}</td>
                    <td className="text-xs">
                      {formatDate(l.startDate)} -{" "}
                      {l.endDate ? formatDate(l.endDate) : "month-to-month"}
                    </td>
                    <td>
                      <Badge tone={state.tone}>{state.label}</Badge>
                      {state.label === "Active" && !leaseOwesRentFor(l, thisMonth) && (
                        <div className="text-xs text-slate-500">no rent due this month</div>
                      )}
                    </td>
                    <td>
                      <div className="flex justify-end gap-2">
                        <Link
                          className="btn-secondary !px-2 !py-1 !text-xs"
                          href={`/leases/${l.id}/edit`}
                        >
                          Edit
                        </Link>
                        <ConfirmButton
                          action={deleteLease}
                          fields={{ id: l.id }}
                          label="Delete"
                          confirm={`Delete the lease for ${l.tenantName} and all its rent payments?`}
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
      <Section title="Add a lease">
        {units.length === 0 ? (
          <Empty>Add a unit first.</Empty>
        ) : (
          <ActionForm action={createLease} submitLabel="Add lease">
            <LeaseFields units={units} />
          </ActionForm>
        )}
      </Section>
    </>
  );
}
