// Builds a Prisma client on the Postgres driver adapter. Shared by the app (src/lib/db.ts) and
// the seed script. Locally DATABASE_URL points at `prisma dev` (local Postgres, no Docker); in
// production it points at Supabase's connection pooler.
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

export function createPrismaClient(url = runtimeDatabaseUrl()): PrismaClient {
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

/**
 * The URL the app connects with. Locally DATABASE_URL; on Vercel the Supabase integration
 * provides POSTGRES_PRISMA_URL (the connection pooler, which suits serverless functions).
 */
export function runtimeDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const url = env.DATABASE_URL || env.POSTGRES_PRISMA_URL;
  return url ? withLibpqSsl(url) : undefined;
}

/**
 * Supabase URLs say `sslmode=require` (encrypt the connection). The `pg` driver would treat
 * that as "also verify the certificate against public CAs", which Supabase's certificate
 * doesn't pass, so ask for the standard libpq meaning: encrypted, like every other Postgres
 * client. Local URLs (sslmode=disable) are unchanged.
 */
export function withLibpqSsl(url: string): string {
  try {
    const parsed = new URL(url);
    if (
      parsed.searchParams.get("sslmode") === "require" &&
      !parsed.searchParams.has("uselibpqcompat")
    ) {
      parsed.searchParams.set("uselibpqcompat", "true");
    }
    return parsed.toString();
  } catch {
    return url;
  }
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
