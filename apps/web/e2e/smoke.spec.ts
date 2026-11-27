import { expect, test } from "@playwright/test";
import { signInAs } from "./support/auth";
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

test("the sign-in page links back to the landing page", async ({ page }) => {
  await page.goto("/signin");
  await page.getByRole("link", { name: "Back to home" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("F1 a signed-in visitor stays signed in on public pages", async ({ page }) => {
  await signInAs(page, "owner");
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Dashboard", exact: true })).toHaveAttribute(
    "href",
    "/owner",
  );
  await expect(page.getByRole("link", { name: "Open my dashboard" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toHaveCount(0);
  await page.goto("/signin");
  await expect(page).toHaveURL(/\/owner$/);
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

test.describe("language", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("Indonesian is the default and English is one click away", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "id");
    await expect(page.getByRole("link", { name: "Masuk", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Ganti ke bahasa Inggris" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("link", { name: "Sign in", exact: true })).toBeVisible();
  });
});
