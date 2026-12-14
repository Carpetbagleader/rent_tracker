import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm, HiddenField } from "@/components/forms";
import { Loading, Section } from "@/components/ui";
import { db } from "@/lib/db";
import { propertyOptions } from "@/lib/data/options";
import { getCurrentPortfolioId } from "@/lib/data/portfolio";
import { updateMortgage } from "../../actions";
import { MortgageFields } from "../../mortgage-fields";

export default function EditMortgagePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <h1 className="page-title">Edit mortgage</h1>
      <Suspense fallback={<Loading />}>
        <EditMortgage params={params} />
      </Suspense>
    </>
  );
}

async function EditMortgage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const portfolioId = await getCurrentPortfolioId();
  const [mortgage, properties] = await Promise.all([
    db.mortgage.findFirst({ where: { id, property: { portfolioId } } }),
    propertyOptions(portfolioId),
  ]);
  if (!mortgage) notFound();
  return (
    <Section title={mortgage.lender}>
      <ActionForm action={updateMortgage} submitLabel="Save changes">
        <HiddenField name="id" value={mortgage.id} />
        <MortgageFields properties={properties} defaults={mortgage} />
      </ActionForm>
    </Section>
  );
}
