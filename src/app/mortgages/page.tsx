import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, ConfirmButton } from "@/components/forms";
import { renewalLabel, renewalReminders } from "@/lib/finance/renewal";
import { Badge, Empty, Loading, Money, Section } from "@/components/ui";
import {
  COMPOUNDING_LABELS,
  PAYMENT_FREQUENCY_LABELS,
  VARIABLE_PAYMENT_STYLE_LABELS,
  type Compounding,
  type PaymentFrequency,
  type VariablePaymentStyle,
} from "@/lib/constants";
import { formatDate, formatMonthsDuration, todayInTimeZone } from "@/lib/dates";
import { db } from "@/lib/db";
import { loadPrimeHistory } from "@/lib/data/dashboard";
import { toMortgageTerms } from "@/lib/data/mappers";
import { propertyOptions } from "@/lib/data/options";
import { getCurrentPortfolioId } from "@/lib/data/portfolio";
import { balanceGapCents, mortgageSnapshot, type MortgageSnapshot } from "@/lib/finance/mortgage";
import { formatBps } from "@/lib/money";
import { createMortgage, deleteMortgage } from "./actions";
import { MortgageFields } from "./mortgage-fields";

/** Basis points of headroom under which we warn that the trigger rate is close. */
const TRIGGER_WARNING_BPS = 50;

export default function MortgagesPage() {
  return (
    <>
      <h1 className="page-title">Mortgages</h1>
      <Suspense fallback={<Loading />}>
        <MortgagesContent />
      </Suspense>
    </>
  );
}

function formatMonths(months: number | null): string {
  return months === null ? "never (payment below interest)" : formatMonthsDuration(months);
}

async function MortgagesContent() {
  const portfolioId = await getCurrentPortfolioId();
  const today = todayInTimeZone();
  const [mortgages, primeHistory, properties] = await Promise.all([
    db.mortgage.findMany({
      where: { property: { portfolioId } },
      include: { property: true },
      orderBy: [{ property: { name: "asc" } }, { termEnd: "asc" }],
    }),
    loadPrimeHistory(),
    propertyOptions(portfolioId),
  ]);
  const renewals = new Map(renewalReminders(mortgages, today).map((r) => [r.mortgage.id, r]));

  return (
    <>
      {mortgages.length === 0 && (
        <Section title="Mortgages">
          <Empty>No mortgages yet.</Empty>
        </Section>
      )}
      {mortgages.map((m) => {
        let snap: MortgageSnapshot | null = null;
        let error: string | null = null;
        try {
          snap = mortgageSnapshot(toMortgageTerms(m), primeHistory, today);
        } catch (e) {
          error = e instanceof Error ? e.message : String(e);
        }
        const balanceGap = snap
          ? balanceGapCents(snap.estimatedBalanceCents, m.currentBalanceCents)
          : 0;
        return (
          <Section
            key={m.id}
            title={`${m.property.name} - ${m.lender}`}
            actions={
              <div className="flex gap-2">
                <Link
                  className="btn-secondary !px-2 !py-1 !text-xs"
                  href={`/mortgages/${m.id}/edit`}
                >
                  Edit
                </Link>
                <ConfirmButton
                  action={deleteMortgage}
                  fields={{ id: m.id }}
                  label="Delete"
                  confirm={`Delete the ${m.lender} mortgage on ${m.property.name}?`}
                />
              </div>
            }
          >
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
              {renewals.has(m.id) && (
                <Badge tone={renewals.get(m.id)!.overdue ? "red" : "amber"}>
                  {renewalLabel(renewals.get(m.id)!)}
                </Badge>
              )}
            </div>

            {error && <p className="text-sm text-red-700">Can&apos;t calculate: {error}</p>}
            {snap && (
              <>
                {snap.triggerRateHit && (
                  <p className="mb-3 rounded-md bg-red-50 p-2 text-sm font-medium text-red-800">
                    Trigger rate reached: the payment no longer covers the interest, so the balance
                    is growing. Contact the lender about raising the payment or a lump sum.
                  </p>
                )}
                {!snap.triggerRateHit &&
                  snap.triggerHeadroomBps !== null &&
                  snap.triggerHeadroomBps <= TRIGGER_WARNING_BPS && (
                    <p className="mb-3 rounded-md bg-amber-50 p-2 text-sm text-amber-900">
                      Close to the trigger rate: a rise of {formatBps(snap.triggerHeadroomBps)}{" "}
                      would stop the payment covering the interest.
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
                    <span className="text-xs text-slate-500">
                      {" "}
                      after {snap.paymentsMade} payments
                    </span>
                  </Stat>
                  <Stat label="Statement balance">
                    <Money cents={m.currentBalanceCents} />
                    {m.balanceAsOf && (
                      <span className="text-xs text-slate-500">
                        {" "}
                        on {formatDate(m.balanceAsOf)}
                      </span>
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
          </Section>
        );
      })}

      <Section title="Add a mortgage">
        {properties.length === 0 ? (
          <Empty>Add a property first.</Empty>
        ) : (
          <ActionForm action={createMortgage} submitLabel="Add mortgage">
            <MortgageFields properties={properties} />
          </ActionForm>
        )}
      </Section>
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
