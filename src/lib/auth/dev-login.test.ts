import { describe, expect, it } from "vitest";
import { devLoginEmail } from "./dev-login";

const local = "postgres://postgres:postgres@localhost:51214/template1";
const env = (e: Record<string, string>) => e as unknown as NodeJS.ProcessEnv;

describe("devLoginEmail", () => {
  it("works only in development, on a local database, when configured", () => {
    expect(
      devLoginEmail(
        env({ NODE_ENV: "development", DATABASE_URL: local, DEV_LOGIN_EMAIL: "Me@X.ca" }),
      ),
    ).toBe("me@x.ca");
  });

  it("is off in production even with a local database", () => {
    expect(
      devLoginEmail(
        env({ NODE_ENV: "production", DATABASE_URL: local, DEV_LOGIN_EMAIL: "me@x.ca" }),
      ),
    ).toBeNull();
  });

  it("is off against a remote database", () => {
    expect(
      devLoginEmail(
        env({
          NODE_ENV: "development",
          DATABASE_URL: "postgresql://u:p@db.abc.supabase.co:5432/postgres",
          DEV_LOGIN_EMAIL: "me@x.ca",
        }),
      ),
    ).toBeNull();
  });

  it("is off when not configured", () => {
    expect(devLoginEmail(env({ NODE_ENV: "development", DATABASE_URL: local }))).toBeNull();
  });
});
