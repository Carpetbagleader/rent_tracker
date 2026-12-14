import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, ConfirmButton } from "@/components/forms";
import { MortgageDetails } from "@/components/mortgage-details";
import { renewalReminders } from "@/lib/finance/renewal";
import { Empty, Loading, Section } from "@/components/ui";
import { todayInTimeZone } from "@/lib/dates";
import { db } from "@/lib/db";
import { loadPrimeHistory } from "@/lib/data/dashboard";
import { propertyOptions } from "@/lib/data/options";
import { getCurrentPortfolioId } from "@/lib/data/portfolio";
import { createMortgage, deleteMortgage } from "./actions";
import { MortgageFields } from "./mortgage-fields";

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
            <MortgageDetails
              mortgage={m}
              primeHistory={primeHistory}
              today={today}
              renewal={renewals.get(m.id)}
            />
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
