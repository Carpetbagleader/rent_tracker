// Local-only test login so the app can be used and tested on this computer without Google.
// It is ONLY active when all of these hold, so it can never work on the live site:
//   - NODE_ENV is "development" (`next dev`; Vercel always builds with "production")
//   - DATABASE_URL points at localhost (the live site uses Supabase)
//   - DEV_LOGIN_EMAIL is set in .env
import { isLocalDatabaseUrl } from "@/lib/prisma-client";
import { normalizeEmail } from "./access";

export function devLoginEmail(env: NodeJS.ProcessEnv = process.env): string | null {
  if (env.NODE_ENV !== "development") return null;
  if (!isLocalDatabaseUrl(env.DATABASE_URL)) return null;
  const email = env.DEV_LOGIN_EMAIL?.trim();
  return email ? normalizeEmail(email) : null;
}
