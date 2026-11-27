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
