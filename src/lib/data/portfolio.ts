import "server-only";
import { connection } from "next/server";
import { db } from "@/lib/db";

/**
 * The portfolio everything belongs to. There's no login yet (Milestone 3), so this is the
 * first portfolio, created on first use. Every query is already scoped by portfolioId, so adding
 * auth later only means changing this one function to look up the signed-in user's portfolio.
 */
export async function getCurrentPortfolioId(): Promise<string> {
  // Wait for a real request: database reads must not run at build time (cacheComponents).
  await connection();
  const existing = await db.portfolio.findFirst({ orderBy: { createdAt: "asc" } });
  if (existing) return existing.id;
  const created = await db.portfolio.create({ data: { name: "Family Portfolio" } });
  return created.id;
}
