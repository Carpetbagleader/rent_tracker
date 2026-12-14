import Link from "next/link";
import { Suspense } from "react";
import { RentRow } from "@/components/rent-row";
import { Empty, Loading, Money, Section } from "@/components/ui";
import {
  formatMonthKey,
  monthKeyOf,
  parseMonthKey,
  shiftMonthKey,
  todayInTimeZone,
} from "@/lib/dates";
import { db } from "@/lib/db";
import { getCurrentPortfolioId } from "@/lib/data/portfolio";
import { expectedRentCents, receivedRentCents, rentStatusFor } from "@/lib/finance/rent";

type SearchParams = Promise<{ month?: string }>;

export default function RentPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <h1 className="page-title">Rent</h1>
      <Suspense fallback={<Loading />}>
        <RentContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function RentContent({ searchParams }: { searchParams: SearchParams }) {
  const { month: requested } = await searchParams;
  const portfolioId = await getCurrentPortfolioId();
  const today = todayInTimeZone();
  const month = requested && parseMonthKey(requested) ? requested : monthKeyOf(today);

  const leases = await db.lease.findMany({
    where: { unit: { property: { portfolioId } } },
    include: { unit: { include: { property: true } }, rentPayments: { where: { period: month } } },
    orderBy: [{ unit: { property: { name: "asc" } } }, { unit: { name: "asc" } }],
  });
  const payments = leases.flatMap((l) => l.rentPayments);
  const rows = leases
    .map((lease) => ({ lease, status: rentStatusFor(lease, payments, month, today) }))
    .filter((r) => r.status !== null);

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <Link className="btn-secondary" href={`/rent?month=${shiftMonthKey(month, -1)}`}>
          &larr; Previous
        </Link>
        <h2 className="text-xl font-semibold">{formatMonthKey(month)}</h2>
        <Link className="btn-secondary" href={`/rent?month=${shiftMonthKey(month, 1)}`}>
          Next &rarr;
        </Link>
        {month !== monthKeyOf(today) && (
          <Link className="text-sm text-emerald-700 underline" href="/rent">
            This month
          </Link>
        )}
        <div className="ml-auto text-sm">
          Received <Money cents={receivedRentCents(payments, month)} /> of{" "}
          <Money cents={expectedRentCents(leases, payments, month)} /> expected
        </div>
      </div>

      <Section title="Rent due this month">
        {rows.length === 0 ? (
          <Empty>No leases owe rent for {formatMonthKey(month)}.</Empty>
        ) : (
          <div className="space-y-4">
            {rows.map(({ lease, status }) => {
              return (
                <RentRow
                  key={lease.id}
                  lease={lease}
                  place={`${lease.unit.property.name} - ${lease.unit.name}`}
                  status={status!}
                  month={month}
                  today={today}
                />
              );
            })}
          </div>
        )}
      </Section>
    </>
  );
}
