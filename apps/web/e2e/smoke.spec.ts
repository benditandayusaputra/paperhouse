import { expect, test } from "@playwright/test";
import { expectNoSeriousA11yViolations } from "./support/axe";

const apiURL = process.env.E2E_API_URL ?? "";

test("smoke: home page and API health", async ({ page, request }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Find research roles. Prove every contribution." }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page, "A1");

  const health = await request.get(`${apiURL}/api/v1/healthz`);
  expect(health.status()).toBe(200);
});

test.describe("landing motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("sections fade in as they scroll into view", async ({ page }) => {
    await page.goto("/");
    const block = page.locator("[data-reveal]", {
      has: page.locator("h2", { hasText: "Every portfolio carries a QR code" }),
    });
    await expect(block).toHaveCSS("opacity", "0");
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(block).toHaveCSS("opacity", "1");
  });
});
