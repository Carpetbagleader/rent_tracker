// Prisma CLI configuration (Prisma 7 reads settings from here, not from schema.prisma).
// DATABASE_URL comes from .env so the same code works locally (SQLite) and in production.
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
    url: process.env.DATABASE_URL,
  },
});
