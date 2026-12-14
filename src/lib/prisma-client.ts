// Builds a Prisma client on the Postgres driver adapter. Shared by the app (src/lib/db.ts) and
// the seed script. Locally DATABASE_URL points at `prisma dev` (local Postgres, no Docker); in
// production it points at Supabase's connection pooler.
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

export function createPrismaClient(url = process.env.DATABASE_URL): PrismaClient {
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

/** True for a database on this computer (local dev). Used to keep sample data off production. */
export function isLocalDatabaseUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const host = new URL(url).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  } catch {
    return false;
  }
}
