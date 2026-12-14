// Prisma CLI configuration (Prisma 7 reads settings from here, not from schema.prisma).
// Locally DATABASE_URL points at `prisma dev` (local Postgres). With Supabase, migrations need a
// direct (session) connection, so DIRECT_URL is used when set; the app itself uses DATABASE_URL.
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // process.env (not Prisma's env() helper, which throws when unset) so that
    // `prisma generate` during `npm install` works before .env has been created.
    // On Vercel the Supabase integration provides POSTGRES_URL_NON_POOLING (a direct/session
    // connection, which migrations need).
    url: process.env.DIRECT_URL || process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL,
    // `prisma dev` runs a separate empty shadow database for `prisma migrate dev`.
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
