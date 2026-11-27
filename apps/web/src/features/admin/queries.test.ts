import { describe, expect, it } from "vitest";
import { auditCsvHref } from "./queries";

describe("auditCsvHref F11.3", () => {
  it("carries the same filters as the list", () => {
    expect(
      auditCsvHref({ action: ["verified", "signed"], q: "PH-REC", from: "2026-11-01", page: 3 }),
    ).toBe("/api/v1/admin/audit.csv?action=verified%2Csigned&from=2026-11-01&q=PH-REC");
  });

  it("has no query string without filters", () => {
    expect(auditCsvHref({ action: [] })).toBe("/api/v1/admin/audit.csv");
  });
});
