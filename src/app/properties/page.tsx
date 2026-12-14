import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, ConfirmButton } from "@/components/forms";
import { Empty, Loading, Money, Section } from "@/components/ui";
import { db } from "@/lib/db";
import { getCurrentPortfolioId } from "@/lib/data/portfolio";
import { sumCents } from "@/lib/money";
import { createProperty, deleteProperty } from "./actions";
import { PropertyFields } from "./property-fields";

export default function PropertiesPage() {
  return (
    <>
      <h1 className="page-title">Properties</h1>
      <Suspense fallback={<Loading />}>
        <PropertyList />
      </Suspense>
      <Section title="Add a property">
        <ActionForm action={createProperty} submitLabel="Add property">
          <PropertyFields />
        </ActionForm>
      </Section>
    </>
  );
}

async function PropertyList() {
  const portfolioId = await getCurrentPortfolioId();
  const properties = await db.property.findMany({
    where: { portfolioId },
    orderBy: { name: "asc" },
    include: { units: true, _count: { select: { mortgages: true } } },
  });
  if (properties.length === 0) {
    return (
      <Section title="Your properties">
        <Empty>No properties yet. Add your first one below.</Empty>
      </Section>
    );
  }
  return (
    <Section title="Your properties">
      <table className="table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Address</th>
            <th className="num">Units</th>
            <th className="num">Vacant</th>
            <th className="num">Market rent / month</th>
            <th className="num">Mortgages</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {properties.map((p) => (
            <tr key={p.id}>
              <td className="font-medium">
                <Link href={`/properties/${p.id}`} className="text-emerald-700 hover:underline">
                  {p.name}
                </Link>
                {p.notes && <div className="text-xs font-normal text-slate-500">{p.notes}</div>}
              </td>
              <td>{p.address}</td>
              <td className="num">{p.units.length}</td>
              <td className="num">{p.units.filter((u) => u.status === "vacant").length}</td>
              <td className="num">
                <Money cents={sumCents(p.units.map((u) => u.marketRentCents))} />
              </td>
              <td className="num">{p._count.mortgages}</td>
              <td>
                <div className="flex justify-end gap-2">
                  <Link className="btn-secondary !px-2 !py-1 !text-xs" href={`/properties/${p.id}`}>
                    Open / edit
                  </Link>
                  <ConfirmButton
                    action={deleteProperty}
                    fields={{ id: p.id }}
                    label="Delete"
                    confirm={`Delete ${p.name} and ALL its units, leases, rent payments, mortgages and expenses? This can't be undone.`}
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}
