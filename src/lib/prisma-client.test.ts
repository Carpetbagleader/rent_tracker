import { describe, expect, it } from "vitest";
import { isLocalDatabaseUrl, runtimeDatabaseUrl, withLibpqSsl } from "./prisma-client";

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

describe("runtimeDatabaseUrl", () => {
  const env = (e: Record<string, string>) => e as unknown as NodeJS.ProcessEnv;

  it("prefers DATABASE_URL, then the Supabase integration's pooled URL", () => {
    expect(runtimeDatabaseUrl(env({ DATABASE_URL: "postgres://a@localhost/x" }))).toBe(
      "postgres://a@localhost/x",
    );
    expect(
      runtimeDatabaseUrl(
        env({ POSTGRES_PRISMA_URL: "postgres://b@pooler.example.com:6543/postgres" }),
      ),
    ).toBe("postgres://b@pooler.example.com:6543/postgres");
    expect(runtimeDatabaseUrl(env({}))).toBeUndefined();
  });

  it("uses libpq's meaning of sslmode=require, keeping other parameters", () => {
    expect(withLibpqSsl("postgres://u:p@h:6543/db?sslmode=require&pgbouncer=true")).toBe(
      "postgres://u:p@h:6543/db?sslmode=require&pgbouncer=true&uselibpqcompat=true",
    );
    expect(withLibpqSsl("postgres://u:p@localhost:51214/t?sslmode=disable")).toBe(
      "postgres://u:p@localhost:51214/t?sslmode=disable",
    );
    expect(withLibpqSsl("postgres://u:p@h/db?sslmode=require&uselibpqcompat=false")).toBe(
      "postgres://u:p@h/db?sslmode=require&uselibpqcompat=false",
    );
  });
});
