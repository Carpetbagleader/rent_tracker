import Link from "next/link";
import { Suspense } from "react";
import { RentRow } from "@/components/rent-row";
import { Badge, Empty, Loading, Money, Section } from "@/components/ui";
import { formatMonthKey, monthKeyOf, todayInTimeZone } from "@/lib/dates";
import { db } from "@/lib/db";
import { requireAccess } from "@/lib/data/portfolio";
import { expectedRentCents, receivedRentCents, rentStatusFor } from "@/lib/finance/rent";

export default function TenantsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <TenantsContent />
    </Suspense>
  );
}

/** This month's rent for every tenant, grouped by property, with Mark received / Undo. */
async function TenantsContent() {
  const access = await requireAccess("viewer");
  const canEdit = access.role !== "viewer";
  const today = todayInTimeZone();
  const month = monthKeyOf(today);

  const properties = await db.property.findMany({
    where: { portfolioId: access.portfolioId },
    orderBy: { name: "asc" },
    include: {
      units: {
        orderBy: { name: "asc" },
        include: { leases: { include: { rentPayments: { where: { period: month } } } } },
      },
    },
  });

  const groups = properties.map((p) => {
    const leases = p.units.flatMap((u) => u.leases.map((l) => ({ ...l, unitName: u.name })));
    const payments = leases.flatMap((l) => l.rentPayments);
    const rows = leases
      .map((lease) => ({ lease, status: rentStatusFor(lease, payments, month, today) }))
      .filter((r): r is typeof r & { status: NonNullable<typeof r.status> } => r.status !== null)
      // Not paid first (overdue before due), then paid; A-Z within each.
      .sort(
        (a, b) =>
          rank(a.status) - rank(b.status) || a.lease.tenantName.localeCompare(b.lease.tenantName),
      );
    return {
      property: p,
      rows,
      paid: rows.filter((r) => r.status.outstandingCents === 0).length,
      expected: expectedRentCents(leases, payments, month),
      received: receivedRentCents(leases, payments, month),
    };
  });

  const all = groups.flatMap((g) => g.rows);
  const paid = all.filter((r) => r.status.outstandingCents === 0).length;
  const expected = groups.reduce((t, g) => t + g.expected, 0);
  const received = groups.reduce((t, g) => t + g.received, 0);

  return (
    <>
      <h1 className="page-title !mb-1">Tenants - {formatMonthKey(month)}</h1>
      <p className="mb-5 text-sm text-slate-600">
        Received <Money cents={received} /> of <Money cents={expected} /> ·{" "}
        <span className="text-emerald-700">{paid} paid</span> ·{" "}
        <span className={all.length - paid ? "text-red-700" : ""}>
          {all.length - paid} not paid
        </span>
      </p>

      {groups.length === 0 && <Empty>No properties yet.</Empty>}
      {groups.map((g) => (
        <Section
          key={g.property.id}
          title={
            <Link href={`/properties/${g.property.id}`} className="hover:text-emerald-700">
              {g.property.name}
            </Link>
          }
          actions={
            g.rows.length > 0 && (
              <Badge tone={g.paid === g.rows.length ? "green" : "amber"}>
                {g.paid} of {g.rows.length} paid
              </Badge>
            )
          }
        >
          {g.rows.length === 0 ? (
            <Empty>No tenants owe rent this month.</Empty>
          ) : (
            <div className="space-y-3">
              {g.rows.map(({ lease, status }) => (
                <RentRow
                  key={lease.id}
                  lease={lease}
                  place={lease.unitName}
                  status={status}
                  month={month}
                  today={today}
                  canEdit={canEdit}
                />
              ))}
            </div>
          )}
        </Section>
      ))}
    </>
  );
}

/** Sort order: overdue, then due, then paid. */
function rank(s: { overdue: boolean; outstandingCents: number }): number {
  if (s.overdue) return 0;
  return s.outstandingCents > 0 ? 1 : 2;
}
