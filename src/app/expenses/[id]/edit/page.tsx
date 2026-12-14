import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm, HiddenField } from "@/components/forms";
import { Loading, Section } from "@/components/ui";
import { db } from "@/lib/db";
import { propertyOptions, unitOptions } from "@/lib/data/options";
import { getCurrentPortfolioId } from "@/lib/data/portfolio";
import { updateExpense } from "../../actions";
import { ExpenseFields } from "../../expense-fields";

export default function EditExpensePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <h1 className="page-title">Edit expense</h1>
      <Suspense fallback={<Loading />}>
        <EditExpense params={params} />
      </Suspense>
    </>
  );
}

async function EditExpense({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const portfolioId = await getCurrentPortfolioId();
  const [expense, properties, units] = await Promise.all([
    db.expense.findFirst({ where: { id, property: { portfolioId } } }),
    propertyOptions(portfolioId),
    unitOptions(portfolioId),
  ]);
  if (!expense) notFound();
  return (
    <Section title={expense.description ?? "Expense"}>
      <ActionForm action={updateExpense} submitLabel="Save changes">
        <HiddenField name="id" value={expense.id} />
        <ExpenseFields properties={properties} units={units} defaults={expense} />
      </ActionForm>
    </Section>
  );
}
