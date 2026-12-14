import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm, HiddenField } from "@/components/forms";
import { Loading, Section } from "@/components/ui";
import { db } from "@/lib/db";
import { unitOptions } from "@/lib/data/options";
import { getCurrentPortfolioId } from "@/lib/data/portfolio";
import { updateLease } from "../../actions";
import { LeaseFields } from "../../lease-fields";

export default function EditLeasePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <h1 className="page-title">Edit lease</h1>
      <Suspense fallback={<Loading />}>
        <EditLease params={params} />
      </Suspense>
    </>
  );
}

async function EditLease({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const portfolioId = await getCurrentPortfolioId();
  const [lease, units] = await Promise.all([
    db.lease.findFirst({ where: { id, unit: { property: { portfolioId } } } }),
    unitOptions(portfolioId),
  ]);
  if (!lease) notFound();
  return (
    <Section title={lease.tenantName}>
      <ActionForm action={updateLease} submitLabel="Save changes">
        <HiddenField name="id" value={lease.id} />
        <LeaseFields units={units} defaults={lease} />
      </ActionForm>
    </Section>
  );
}
