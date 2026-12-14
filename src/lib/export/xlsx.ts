import "server-only";
import writeExcelFile, { type Cell } from "write-excel-file/node";
import type { Report, SummaryRow } from "./report";

const MONEY_FORMAT = "#,##0.00;-#,##0.00";
const DATE_FORMAT = "yyyy-mm-dd";

const header = (labels: string[]): Cell[] =>
  labels.map((value) => ({ value, type: String, fontWeight: "bold" }));
const text = (value: string | null): Cell => (value ? { value, type: String } : null);
/** Cents to a dollar cell. Display only: all math is done in cents before this point. */
const money = (cents: number, bold = false): Cell => ({
  value: cents / 100,
  type: Number,
  format: MONEY_FORMAT,
  ...(bold ? { fontWeight: "bold" as const } : {}),
});
const date = (d: Date | null): Cell => (d ? { value: d, type: Date, format: DATE_FORMAT } : null);

function summaryRow(r: SummaryRow, bold = false): Cell[] {
  return [
    { value: r.property, type: String, ...(bold ? { fontWeight: "bold" as const } : {}) },
    money(r.expectedRentCents, bold),
    money(r.rentReceivedCents, bold),
    money(r.notReceivedCents, bold),
    money(r.mortgageCents, bold),
    money(r.expensesCents, bold),
    money(r.moneyOutCents, bold),
    money(r.netCents, bold),
    money(r.vacancyLossCents, bold),
    text(r.note),
  ];
}

/** The report as an .xlsx file: Summary, Rent, Expenses and Mortgages sheets. */
export async function reportToXlsx(report: Report, title: string): Promise<Buffer> {
  const summary: Cell[][] = [
    [{ value: title, type: String, fontWeight: "bold" }],
    [],
    header([
      "Property",
      "Rent expected",
      "Rent received",
      "Not yet received",
      "Mortgage",
      "Expenses",
      "Money out",
      "Net cash flow",
      "Vacancy loss",
      "Note",
    ]),
    ...report.summary.map((r) => summaryRow(r)),
    ...(report.summary.length > 1 ? [summaryRow(report.total, true)] : []),
    ...(report.problems.length
      ? [[], [text("Mortgages not calculated:")], ...report.problems.map((p) => [text(p)])]
      : []),
  ];

  const rent: Cell[][] = [
    header([
      "Month",
      "Property",
      "Unit",
      "Tenant",
      "Due date",
      "Rent due",
      "Paid",
      "Owing",
      "Status",
      "Date received",
      "Method",
      "Reference",
    ]),
    ...report.rent.map((r) => [
      text(r.month),
      text(r.property),
      text(r.unit),
      text(r.tenant),
      date(r.dueDate),
      money(r.dueCents),
      money(r.paidCents),
      money(r.owingCents),
      text(r.status),
      date(r.paidDate),
      text(r.method),
      text(r.reference),
    ]),
  ];

  const expenses: Cell[][] = [
    header(["Date", "Property", "Unit", "Category", "Description", "Amount", "Monthly"]),
    ...report.expenses.map((e) => [
      date(e.date),
      text(e.property),
      text(e.unit),
      text(e.category),
      text(e.description),
      money(e.amountCents),
      text(e.recurring ? "Yes" : "No"),
    ]),
  ];

  const mortgages: Cell[][] = [
    header(["Date", "Property", "Lender", "Payment", "Interest", "Principal", "Balance after"]),
    ...report.mortgages.map((m) => [
      date(m.date),
      text(m.property),
      text(m.lender),
      money(m.paymentCents),
      money(m.interestCents),
      money(m.principalCents),
      money(m.balanceCents),
    ]),
  ];

  const widths = (...w: number[]) => w.map((width) => ({ width }));
  return writeExcelFile([
    {
      sheet: "Summary",
      data: summary,
      columns: widths(22, 14, 14, 16, 12, 12, 12, 14, 13, 40),
    },
    {
      sheet: "Rent",
      data: rent,
      columns: widths(9, 20, 14, 20, 12, 11, 11, 11, 16, 14, 11, 16),
      stickyRowsCount: 1,
    },
    {
      sheet: "Expenses",
      data: expenses,
      columns: widths(12, 20, 14, 16, 32, 11, 9),
      stickyRowsCount: 1,
    },
    {
      sheet: "Mortgages",
      data: mortgages,
      columns: widths(12, 20, 18, 12, 12, 12, 15),
      stickyRowsCount: 1,
    },
  ]).toBuffer();
}
