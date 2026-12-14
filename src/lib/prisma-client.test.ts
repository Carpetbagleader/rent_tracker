import { describe, expect, it } from "vitest";
import { isLocalDatabaseUrl } from "./prisma-client";

describe("isLocalDatabaseUrl", () => {
  it("accepts local Postgres URLs", () => {
    expect(isLocalDatabaseUrl("postgres://postgres:postgres@localhost:51214/template1")).toBe(true);
    expect(isLocalDatabaseUrl("postgresql://u:p@127.0.0.1:5432/db")).toBe(true);
  });

  it("rejects remote, missing, or malformed URLs", () => {
    expect(
      isLocalDatabaseUrl("postgresql://u:p@aws-0-ca-central-1.pooler.supabase.com:6543/postgres"),
    ).toBe(false);
    expect(isLocalDatabaseUrl("postgres://u:p@localhost.evil.com/db")).toBe(false);
    expect(isLocalDatabaseUrl(undefined)).toBe(false);
    expect(isLocalDatabaseUrl("not a url")).toBe(false);
  });
});
