import { Suspense } from "react";
import { ActionForm, ConfirmButton, TextField } from "@/components/forms";
import { Badge, Empty, Loading, Section } from "@/components/ui";
import { RATE_SOURCE_LABELS, RATE_SOURCES } from "@/lib/constants";
import { asEnum } from "@/lib/data/mappers";
import { formatDate, formatTimestamp } from "@/lib/dates";
import { autoSyncPrimeRates, lastSyncRuns } from "@/lib/rates/sync";
import { db } from "@/lib/db";
import { requireAccess } from "@/lib/data/portfolio";
import { formatBps } from "@/lib/money";
import { deleteRate, refreshRates, saveRate } from "./actions";

export default function RatesPage() {
  return (
    <>
      <h1 className="page-title">Prime rate history</h1>
      <p className="mb-4 max-w-3xl text-sm text-slate-600">
        Variable mortgages use the prime rate in effect on each payment date. Rates are fetched
        automatically from the Bank of Canada when you open the app (at most every 12 hours). Their
        data is weekly, so a change shows up on the Wednesday after it happened; if your lender
        changed on a different date, add a manual entry. Manual entries are never overwritten.
      </p>
      <Suspense fallback={<Loading />}>
        <SyncStatus />
      </Suspense>
      <Section title="Add or correct a rate">
        <ActionForm action={saveRate} submitLabel="Save rate">
          <TextField name="effectiveDate" label="Effective date" type="date" required />
          <TextField
            name="primeRateBps"
            label="Prime rate (%)"
            required
            inputMode="decimal"
            placeholder="4.45"
          />
        </ActionForm>
      </Section>
      <Suspense fallback={<Loading />}>
        <RateList />
      </Suspense>
    </>
  );
}

async function SyncStatus() {
  await requireAccess("viewer");
  await autoSyncPrimeRates();
  const { lastSuccess, lastAttempt } = await lastSyncRuns();
  const failed = lastAttempt && lastAttempt.status === "error";
  return (
    <div className="card mb-6 flex flex-wrap items-center justify-between gap-3 text-sm">
      <div>
        <p>
          Bank of Canada:{" "}
          {lastSuccess ? (
            <>
              last checked {formatTimestamp(lastSuccess.startedAt)} ({lastSuccess.message})
            </>
          ) : (
            "not fetched yet"
          )}
        </p>
        {failed && (
          <p className="mt-1 text-red-700">
            Last attempt failed {formatTimestamp(lastAttempt.startedAt)}: {lastAttempt.message}
          </p>
        )}
      </div>
      <ActionForm action={refreshRates} submitLabel="Refresh now" pendingLabel="Checking..." />
    </div>
  );
}

async function RateList() {
  await requireAccess("viewer");
  const rates = await db.rateHistory.findMany({ orderBy: { effectiveDate: "desc" } });
  return (
    <Section title="History">
      {rates.length === 0 ? (
        <Empty>No prime rates yet. Variable mortgages need at least one.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="table max-w-xl">
            <thead>
              <tr>
                <th>Effective</th>
                <th className="num">Prime</th>
                <th>Source</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rates.map((r, i) => (
                <tr key={r.id}>
                  <td>
                    {formatDate(r.effectiveDate)} {i === 0 && <Badge tone="green">current</Badge>}
                  </td>
                  <td className="num">{formatBps(r.primeRateBps)}</td>
                  <td>{RATE_SOURCE_LABELS[asEnum(RATE_SOURCES, r.source, "rate source")]}</td>
                  <td className="text-right">
                    <ConfirmButton
                      action={deleteRate}
                      fields={{ id: r.id }}
                      label="Delete"
                      confirm={`Delete the ${formatBps(r.primeRateBps)} rate from ${formatDate(r.effectiveDate)}?`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}
