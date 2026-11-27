import { describe, expect, it } from "vitest";
import { slugFrom } from "./verify-lookup";

describe("slugFrom F6 verify landing", () => {
  it("reads the slug from portfolio and verify links", () => {
    expect(slugFrom("https://paperhouse.example/p/nadia-putri-7f3k9q")).toBe("nadia-putri-7f3k9q");
    expect(slugFrom("https://paperhouse.example/verify/nadia-putri-7f3k9q/?utm=x")).toBe(
      "nadia-putri-7f3k9q",
    );
    expect(slugFrom("  Nadia-Putri-7f3k9q ")).toBe("nadia-putri-7f3k9q");
  });

  it("rejects text that is not a slug", () => {
    expect(slugFrom("")).toBeNull();
    expect(slugFrom("https://evil.example/<script>")).toBeNull();
  });
});
