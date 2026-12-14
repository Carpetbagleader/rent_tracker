import {
  COMPOUNDING_LABELS,
  PAYMENT_FREQUENCY_LABELS,
  VARIABLE_PAYMENT_STYLE_LABELS,
  type Compounding,
  type PaymentFrequency,
  type VariablePaymentStyle,
} from "@/lib/constants";
import { formatDate, formatMonthsDuration } from "@/lib/dates";
import { toMortgageTerms } from "@/lib/data/mappers";
import {
  balanceGapCents,
  mortgageSnapshot,
  type MortgageSnapshot,
  type PrimeRatePoint,
} from "@/lib/finance/mortgage";
import { renewalLabel, type RenewalReminder } from "@/lib/finance/renewal";
import { formatBps } from "@/lib/money";
import type { Mortgage } from "@/generated/prisma/client";
import { Badge, Money } from "./ui";

/** Basis points of headroom under which we warn that the trigger rate is close. */
const TRIGGER_WARNING_BPS = 50;

function formatMonths(months: number | null): string {
  return months === null ? "never (payment below interest)" : formatMonthsDuration(months);
}

/** Rate, payment, split, balance and warnings for one mortgage (used on /mortgages and a property's page). */
export function MortgageDetails({
  mortgage: m,
  primeHistory,
  today,
  renewal,
}: {
  mortgage: Mortgage;
  primeHistory: readonly PrimeRatePoint[];
  today: Date;
  renewal?: RenewalReminder<Mortgage>;
}) {
  let snap: MortgageSnapshot | null = null;
  let error: string | null = null;
  try {
    snap = mortgageSnapshot(toMortgageTerms(m), primeHistory, today);
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  const balanceGap = snap ? balanceGapCents(snap.estimatedBalanceCents, m.currentBalanceCents) : 0;
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        <Badge tone={m.type === "fixed" ? "slate" : "amber"}>
          {m.type === "fixed"
            ? `Fixed ${formatBps(m.annualRateBps ?? 0)}`
            : `Variable: prime ${m.spreadFromPrimeBps! >= 0 ? "+" : "-"} ${formatBps(Math.abs(m.spreadFromPrimeBps ?? 0))}`}
        </Badge>
        {m.variablePaymentStyle && (
          <Badge>
            {VARIABLE_PAYMENT_STYLE_LABELS[m.variablePaymentStyle as VariablePaymentStyle]}
          </Badge>
        )}
        <Badge>{PAYMENT_FREQUENCY_LABELS[m.paymentFrequency as PaymentFrequency]}</Badge>
        <Badge>{COMPOUNDING_LABELS[m.compounding as Compounding]} compounding</Badge>
        <span className="text-slate-500">
          Term {formatDate(m.termStart)} - {formatDate(m.termEnd)}
        </span>
        {renewal && <Badge tone={renewal.overdue ? "red" : "amber"}>{renewalLabel(renewal)}</Badge>}
      </div>

      {error && <p className="text-sm text-red-700">Can&apos;t calculate: {error}</p>}
      {snap && (
        <>
          {snap.triggerRateHit && (
            <p className="mb-3 rounded-md bg-red-50 p-2 text-sm font-medium text-red-800">
              Trigger rate reached: the payment no longer covers the interest, so the balance is
              growing. Contact the lender about raising the payment or a lump sum.
            </p>
          )}
          {!snap.triggerRateHit &&
            snap.triggerHeadroomBps !== null &&
            snap.triggerHeadroomBps <= TRIGGER_WARNING_BPS && (
              <p className="mb-3 rounded-md bg-amber-50 p-2 text-sm text-amber-900">
                Close to the trigger rate: a rise of {formatBps(snap.triggerHeadroomBps)} would stop
                the payment covering the interest.
              </p>
            )}
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Rate today">{formatBps(snap.annualRateBps)}</Stat>
            <Stat label="Payment">
              <Money cents={snap.paymentCents} />
              {m.paymentCents === null && (
                <span className="text-xs text-slate-500"> (calculated)</span>
              )}
            </Stat>
            <Stat label="Next payment split">
              <Money cents={snap.nextInterestCents} /> interest /{" "}
              <Money cents={snap.nextPrincipalCents} /> principal
            </Stat>
            <Stat label="Remaining amortization">
              {formatMonths(snap.remainingAmortizationMonths)}
            </Stat>
            <Stat label="Estimated balance">
              <Money cents={snap.estimatedBalanceCents} />
              <span className="text-xs text-slate-500"> after {snap.paymentsMade} payments</span>
            </Stat>
            <Stat label="Statement balance">
              <Money cents={m.currentBalanceCents} />
              {m.balanceAsOf && (
                <span className="text-xs text-slate-500"> on {formatDate(m.balanceAsOf)}</span>
              )}
            </Stat>
            {snap.triggerRateBps !== null && (
              <Stat label="Trigger rate">{formatBps(snap.triggerRateBps)}</Stat>
            )}
            {Math.abs(balanceGap) > 100_00 && (
              <Stat label="Estimate vs statement">
                <Money cents={balanceGap} colored />
                <span className="block text-xs text-slate-500">
                  Prepayments or date differences; update the term start balance if needed.
                </span>
              </Stat>
            )}
          </dl>
        </>
      )}
    </>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
