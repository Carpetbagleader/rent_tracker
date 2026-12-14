// Guard: every table must have row level security enabled in a migration, because Supabase
// exposes tables in the public schema through its REST API with a public key. Add
// `ALTER TABLE "Name" ENABLE ROW LEVEL SECURITY;` to the migration that creates a new model.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..", "..");
const schema = readFileSync(join(root, "prisma", "schema.prisma"), "utf8");
const migrationsDir = join(root, "prisma", "migrations");
const migrations = readdirSync(migrationsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => readFileSync(join(migrationsDir, d.name, "migration.sql"), "utf8"))
  .join("\n");

describe("database security", () => {
  const models = [...schema.matchAll(/^model (\w+) \{/gm)].map((m) => m[1]);

  it("finds the models", () => {
    expect(models.length).toBeGreaterThan(10);
  });

  it.each(models)("table %s has row level security enabled", (model) => {
    expect(migrations).toContain(`ALTER TABLE "${model}" ENABLE ROW LEVEL SECURITY;`);
  });
});
