import { Suspense } from "react";
import { connection } from "next/server";
import { ActionForm, ConfirmButton, TextField } from "@/components/forms";
import { Badge, Empty, Loading, Section } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatBps } from "@/lib/money";
import { deleteRate, saveRate } from "./actions";

export default function RatesPage() {
  return (
    <>
      <h1 className="page-title">Prime rate history</h1>
      <p className="mb-4 max-w-3xl text-sm text-slate-600">
        Variable mortgages use the prime rate in effect on each payment date. For now, enter changes
        by hand; Milestone 2 will fetch them automatically from the Bank of Canada. The seeded
        history is sample data: check it against your lender before relying on it.
      </p>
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

async function RateList() {
  await connection();
  const rates = await db.rateHistory.findMany({ orderBy: { effectiveDate: "desc" } });
  return (
    <Section title="History">
      {rates.length === 0 ? (
        <Empty>No prime rates yet. Variable mortgages need at least one.</Empty>
      ) : (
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
                <td>{r.source}</td>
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
      )}
    </Section>
  );
}
