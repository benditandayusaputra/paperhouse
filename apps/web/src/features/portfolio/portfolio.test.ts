import { describe, expect, test } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { publicLink, publicQrSrc } from "./links";
import { portfolioErrorMessage } from "./messages";

describe("portfolio helpers", () => {
  test("F6.4 sign errors map to clear messages", () => {
    expect(portfolioErrorMessage(new ApiError(422, "portfolio_empty", "x"))).toMatch(
      /Choose at least one verified entry/,
    );
    expect(
      portfolioErrorMessage(new ApiError(422, "portfolio_has_unverified_entries", "x")),
    ).toMatch(/must be verified before you sign/);
    expect(portfolioErrorMessage(new ApiError(403, "portfolio_mode_never", "x"))).toMatch(
      /never public/,
    );
    expect(portfolioErrorMessage(new ApiError(500, "internal", "Server said no."))).toBe(
      "Server said no.",
    );
  });

  test("F6.6 the public link and QR come from the slug", () => {
    expect(
      publicLink("https://paperhouse.demo/verify/nadia-putri-7f3k9q", "nadia-putri-7f3k9q"),
    ).toBe("https://paperhouse.demo/p/nadia-putri-7f3k9q");
    expect(publicQrSrc("nadia-putri-7f3k9q")).toBe(
      "/api/v1/public/portfolios/nadia-putri-7f3k9q/qr.svg",
    );
  });
});
