import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, ConfirmButton, HiddenField, SelectField, TextField } from "@/components/forms";
import { Badge, Empty, Loading, Money, Section, options } from "@/components/ui";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS, type PaymentMethod } from "@/lib/constants";
import {
  formatDate,
  formatMonthKey,
  monthKeyOf,
  parseMonthKey,
  shiftMonthKey,
  toDateOnlyString,
  todayInTimeZone,
} from "@/lib/dates";
import { db } from "@/lib/db";
import { getCurrentPortfolioId } from "@/lib/data/portfolio";
import { expectedRentCents, receivedRentCents, rentStatusFor } from "@/lib/finance/rent";
import { centsToInputValue } from "@/lib/money";
import { deleteRentPayment, markRentReceived } from "./actions";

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
              const s = status!;
              const payment = lease.rentPayments[0];
              const badge =
                s.outstandingCents === 0
                  ? { label: "Paid", tone: "green" as const }
                  : s.overdue
                    ? {
                        label: s.paidCents > 0 ? "Partial - overdue" : "Overdue",
                        tone: "red" as const,
                      }
                    : { label: s.paidCents > 0 ? "Partial" : "Due", tone: "amber" as const };
              return (
                <div key={lease.id} className="rounded-md border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <span className="font-medium">{lease.tenantName}</span>
                    <span className="text-slate-500">
                      {lease.unit.property.name} - {lease.unit.name}
                    </span>
                    <span>Due {formatDate(s.dueDate)}</span>
                    <span>
                      <Money cents={s.paidCents} /> / <Money cents={s.dueCents} />
                    </span>
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                    {payment?.paidDate && (
                      <span className="text-xs text-slate-500">
                        last received {formatDate(payment.paidDate)}
                        {payment.method &&
                          ` by ${PAYMENT_METHOD_LABELS[payment.method as PaymentMethod] ?? payment.method}`}
                        {payment.reference && ` (${payment.reference})`}
                      </span>
                    )}
                    {payment && (
                      <span className="ml-auto">
                        <ConfirmButton
                          action={deleteRentPayment}
                          fields={{ id: payment.id }}
                          label="Undo"
                          confirm={`Remove the payment record for ${lease.tenantName}, ${formatMonthKey(month)}?`}
                        />
                      </span>
                    )}
                  </div>
                  {s.outstandingCents > 0 && (
                    <div className="mt-3">
                      <ActionForm
                        action={markRentReceived}
                        submitLabel="Mark rent received"
                        className="grid gap-2 sm:grid-cols-4"
                      >
                        <HiddenField name="leaseId" value={lease.id} />
                        <HiddenField name="period" value={month} />
                        <TextField
                          name="amountPaidCents"
                          label="Amount ($)"
                          inputMode="decimal"
                          defaultValue={centsToInputValue(s.outstandingCents)}
                        />
                        <TextField
                          name="paidDate"
                          label="Date received"
                          type="date"
                          defaultValue={toDateOnlyString(today)}
                        />
                        <SelectField
                          name="method"
                          label="Method"
                          options={options(PAYMENT_METHODS, PAYMENT_METHOD_LABELS)}
                          defaultValue="etransfer"
                        />
                        <TextField name="reference" label="Reference / note" />
                      </ActionForm>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Section>
    </>
  );
}
