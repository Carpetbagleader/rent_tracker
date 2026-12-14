import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm, HiddenField } from "@/components/forms";
import { Loading, Section } from "@/components/ui";
import { db } from "@/lib/db";
import { propertyOptions } from "@/lib/data/options";
import { getCurrentPortfolioId } from "@/lib/data/portfolio";
import { updateUnit } from "../../actions";
import { UnitFields } from "../../unit-fields";

export default function EditUnitPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <h1 className="page-title">Edit unit</h1>
      <Suspense fallback={<Loading />}>
        <EditUnit params={params} />
      </Suspense>
    </>
  );
}

async function EditUnit({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const portfolioId = await getCurrentPortfolioId();
  const [unit, properties] = await Promise.all([
    db.unit.findFirst({
      where: { id, property: { portfolioId } },
      include: { vacancies: { where: { endDate: null } } },
    }),
    propertyOptions(portfolioId),
  ]);
  if (!unit) notFound();
  return (
    <Section title={unit.name}>
      <ActionForm action={updateUnit} submitLabel="Save changes">
        <HiddenField name="id" value={unit.id} />
        <UnitFields
          properties={properties}
          defaults={{ ...unit, vacantSince: unit.vacancies[0]?.startDate ?? null }}
        />
      </ActionForm>
    </Section>
  );
}
