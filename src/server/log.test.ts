import { describe, expect, it } from "vitest";
import { dbUnavailable, safeError } from "./log";

describe("safeError", () => {
  it("says where an IMAP connection was lost and what the server said", () => {
    const err = Object.assign(new Error("Connection not available"), { code: "NoConnection", reason: "Too many connections", rejectedFrom: "mailboxLock", path: "INBOX" });
    expect(safeError(err)).toBe('Connection not available (server said "Too many connections"; at mailboxLock "INBOX"; NoConnection)');
  });

  it("adds only what an error carries", () => {
    expect(safeError(new Error("boom"))).toBe("boom");
    expect(safeError(Object.assign(new Error("Connection not available"), { code: "NoConnection", rejectedFrom: "connect" }))).toBe(
      "Connection not available (at connect; NoConnection)",
    );
  });
});

describe("dbUnavailable", () => {
  const drizzle = (code: string) => Object.assign(new Error("Failed query"), { query: "select 1", params: [], cause: Object.assign(new Error("x"), { code }) });

  it("spots Postgres refusing the connection, wrapped by Drizzle or not", () => {
    expect(dbUnavailable(drizzle("53300"))).toBe(true);
    expect(dbUnavailable(Object.assign(new Error("sorry, too many clients already"), { code: "53300" }))).toBe(true);
    expect(dbUnavailable(drizzle("08006"))).toBe(true);
    expect(dbUnavailable(Object.assign(new Error("write CONNECT_TIMEOUT"), { code: "CONNECT_TIMEOUT" }))).toBe(true);
  });

  it("leaves failed queries alone", () => {
    expect(dbUnavailable(drizzle("23505"))).toBe(false);
    expect(dbUnavailable(new Error("boom"))).toBe(false);
    expect(dbUnavailable(null)).toBe(false);
  });
});
