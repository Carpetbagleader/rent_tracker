import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm, HiddenField } from "@/components/forms";
import { Loading, Section } from "@/components/ui";
import { db } from "@/lib/db";
import { getCurrentPortfolioId } from "@/lib/data/portfolio";
import { updateProperty } from "../../actions";
import { PropertyFields } from "../../property-fields";

export default function EditPropertyPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <h1 className="page-title">Edit property</h1>
      <Suspense fallback={<Loading />}>
        <EditProperty params={params} />
      </Suspense>
    </>
  );
}

async function EditProperty({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const portfolioId = await getCurrentPortfolioId();
  const property = await db.property.findFirst({ where: { id, portfolioId } });
  if (!property) notFound();
  return (
    <Section title={property.name}>
      <ActionForm action={updateProperty} submitLabel="Save changes">
        <HiddenField name="id" value={property.id} />
        <PropertyFields defaults={property} />
      </ActionForm>
    </Section>
  );
}
