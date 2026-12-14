// Prisma CLI configuration (Prisma 7 reads settings from here, not from schema.prisma).
// DATABASE_URL comes from .env so the same code works locally (SQLite) and in production.
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
