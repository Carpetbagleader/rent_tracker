import { ActionForm, ConfirmButton, HiddenField, SelectField, TextField } from "@/components/forms";
import { Badge, Money, options } from "@/components/ui";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS, type PaymentMethod } from "@/lib/constants";
import { formatDate, formatMonthKey, toDateOnlyString, type MonthKey } from "@/lib/dates";
import type { RentStatus } from "@/lib/finance/rent";
import { centsToInputValue } from "@/lib/money";
import { deleteRentPayment, markRentReceived } from "@/app/rent/actions";

/** One lease's rent for a month: paid/due/overdue, the last payment, and "Mark rent received". */
export function RentRow({
  lease,
  place,
  status: s,
  month,
  today,
  canEdit = true,
}: {
  lease: {
    id: string;
    tenantName: string;
    /** Payments for `month` only. */
    rentPayments: {
      id: string;
      paidDate: Date | null;
      method: string | null;
      reference: string | null;
    }[];
  };
  /** "Property - Unit" or just the unit name. */
  place: string;
  status: RentStatus;
  month: MonthKey;
  today: Date;
  canEdit?: boolean;
}) {
  const payment = lease.rentPayments[0];
  const badge = s.assumed
    ? { label: "Assumed paid", tone: "slate" as const }
    : s.outstandingCents === 0
      ? { label: "Paid", tone: "green" as const }
      : s.overdue
        ? {
            label: s.paidCents > 0 ? "Partial - overdue" : "Overdue",
            tone: "red" as const,
          }
        : { label: s.paidCents > 0 ? "Partial" : "Due", tone: "amber" as const };
  return (
    <div className="rounded-md border border-slate-200 p-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="font-medium">{lease.tenantName}</span>
        <span className="text-slate-500">{place}</span>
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
        {payment && canEdit && (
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
      {s.assumed && (
        <p className="mt-1 text-xs text-slate-500">
          Due before rent tracking started for this lease, so it counts as paid.
        </p>
      )}
      {s.outstandingCents > 0 && canEdit && (
        <details className="mt-2">
          <summary className="btn-secondary inline-block cursor-pointer list-none !px-2 !py-1 !text-xs select-none">
            Mark rent received
          </summary>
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
        </details>
      )}
    </div>
  );
}
