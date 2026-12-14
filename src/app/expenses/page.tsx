import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, ConfirmButton } from "@/components/forms";
import { Badge, Empty, Loading, Money, Section } from "@/components/ui";
import { EXPENSE_CATEGORY_LABELS, type ExpenseCategory } from "@/lib/constants";
import { formatDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { propertyOptions, unitOptions } from "@/lib/data/options";
import { getCurrentPortfolioId } from "@/lib/data/portfolio";
import { createExpense, deleteExpense } from "./actions";
import { ExpenseFields } from "./expense-fields";

export default function ExpensesPage() {
  return (
    <>
      <h1 className="page-title">Expenses</h1>
      <Suspense fallback={<Loading />}>
        <ExpensesContent />
      </Suspense>
    </>
  );
}

async function ExpensesContent() {
  const portfolioId = await getCurrentPortfolioId();
  const [expenses, properties, units] = await Promise.all([
    db.expense.findMany({
      where: { property: { portfolioId } },
      include: { property: true, unit: true },
      orderBy: [{ recurring: "desc" }, { date: "desc" }],
    }),
    propertyOptions(portfolioId),
    unitOptions(portfolioId),
  ]);

  return (
    <>
      <Section title="Add an expense">
        {properties.length === 0 ? (
          <Empty>Add a property first.</Empty>
        ) : (
          <ActionForm action={createExpense} submitLabel="Add expense">
            <ExpenseFields properties={properties} units={units} />
          </ActionForm>
        )}
      </Section>
      <Section title="All expenses">
        {expenses.length === 0 ? (
          <Empty>No expenses yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Property</th>
                  <th>Category</th>
                  <th>Description</th>
                  <th className="num">Amount</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap">
                      {formatDate(e.date)}
                      {e.recurring && (
                        <div>
                          <Badge tone="amber">Monthly</Badge>
                        </div>
                      )}
                    </td>
                    <td>
                      {e.property.name}
                      {e.unit && <span className="text-slate-500"> - {e.unit.name}</span>}
                    </td>
                    <td>{EXPENSE_CATEGORY_LABELS[e.category as ExpenseCategory] ?? e.category}</td>
                    <td>{e.description}</td>
                    <td className="num">
                      <Money cents={e.amountCents} />
                    </td>
                    <td>
                      <div className="flex justify-end gap-2">
                        <Link
                          className="btn-secondary !px-2 !py-1 !text-xs"
                          href={`/expenses/${e.id}/edit`}
                        >
                          Edit
                        </Link>
                        <ConfirmButton
                          action={deleteExpense}
                          fields={{ id: e.id }}
                          label="Delete"
                          confirm="Delete this expense?"
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  );
}
