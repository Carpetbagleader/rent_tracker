import "server-only";
import { db } from "@/lib/db";

/** Dropdown options for forms, scoped to the portfolio. */
export async function propertyOptions(portfolioId: string) {
  const rows = await db.property.findMany({ where: { portfolioId }, orderBy: { name: "asc" } });
  return rows.map((p) => ({ value: p.id, label: p.name }));
}

export async function unitOptions(portfolioId: string) {
  const rows = await db.unit.findMany({
    where: { property: { portfolioId } },
    include: { property: true },
    orderBy: [{ property: { name: "asc" } }, { name: "asc" }],
  });
  return rows.map((u) => ({ value: u.id, label: `${u.property.name} - ${u.name}` }));
}
