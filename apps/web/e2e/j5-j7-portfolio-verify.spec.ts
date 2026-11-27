import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { activeAgreement, apiCall, owner, verifiedEntry } from "./support/api";
import type { Persona } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";

function personaFor(testInfo: TestInfo): Persona {
  return testInfo.project.name === "mobile" ? "both" : "student";
}

async function setUp(page: Page, testInfo: TestInfo, label: string) {
  const persona = personaFor(testInfo);
  const stamp = `${testInfo.project.name} ${Date.now()}`;
  const description = `${label} ${stamp}`;
  const { agreementId } = await activeAgreement(page, stamp, 21, persona);
  const entryId = await verifiedEntry(page, agreementId, description, persona);
  await apiCall(page, "PUT", "/student/portfolio/public-entries", { entryIds: [] });
  return { agreementId, entryId, description };
}

async function selectAndSign(page: Page, description: string) {
  await page.goto("/student/portfolio");
  await expect(page.getByRole("heading", { level: 1, name: "Portfolio" })).toBeVisible();
  const entry = page.getByRole("checkbox", { name: new RegExp(description) });
  await entry.click();
  await expect(entry).toBeChecked();
  await page.getByRole("button", { name: /^(Sign and create link|Re-sign)$/ }).click();
  await expect(page.getByText("Up to date", { exact: true })).toBeVisible();
  const link = await page.getByRole("textbox", { name: "Your link" }).inputValue();
  return link.split("/p/")[1];
}

test("J5 student selects public entries, signs, copies link; /verify/{slug} shows Valid", async ({
  page,
  context,
}, testInfo) => {
  const { description } = await setUp(page, testInfo, "Counted reading room seats");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);

  const slug = await selectAndSign(page, description);
  const preview = page.getByRole("complementary").filter({ hasText: "Live preview" });
  await expect(preview).toBeVisible();
  await expectNoSeriousA11yViolations(page, "C8");

  await page.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(new RegExp(`/p/${slug}$`));

  await page.goto(`/p/${slug}`);
  await expect(page.getByText(description)).toBeVisible();
  await expect(page.getByRole("img", { name: /QR code that opens the verify page/ })).toBeVisible();
  await expectNoSeriousA11yViolations(page, "A3");

  await page.goto(`/p/${slug}/print`);
  await expect(page.getByRole("button", { name: "Print" })).toBeVisible();
  await expectNoSeriousA11yViolations(page, "A3 print");

  await page.context().clearCookies();
  await page
    .context()
    .addCookies([{ name: "ph_locale", value: "en", url: new URL("/", page.url()).toString() }]);
  await page.goto(`/verify/${slug}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "This record is genuine" }),
  ).toBeVisible();
  await expect(page.getByText("Valid record")).toBeVisible();
  await expect(page.getByText("Signature matches")).toBeVisible();
  await expectNoSeriousA11yViolations(page, "A4");
});

test("J6 student edits a verified public entry (hours 6 to 9); /verify/{slug} shows Changed with the diff", async ({
  page,
}, testInfo) => {
  const { agreementId, description } = await setUp(page, testInfo, "Mapped bus stop shelters");
  const slug = await selectAndSign(page, description);

  await page.goto(`/student/logbook?agreement=${agreementId}`);
  await page.getByRole("button", { name: "Edit entry" }).click();
  const edit = page.getByRole("form", { name: /Edit week \d+/ });
  await edit.getByRole("spinbutton", { name: "Hours" }).fill("9");
  await edit.getByRole("button", { name: "Submit entry" }).click();
  await expect(page.getByText(`Waiting for ${owner} to verify.`)).toBeVisible();

  await page.goto("/student/portfolio");
  await expect(page.getByText("Needs re-sign", { exact: true })).toBeVisible();

  await page.goto(`/verify/${slug}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "This record changed after it was signed" }),
  ).toBeVisible();
  await expect(page.getByText("Not valid").first()).toBeVisible();
  await expect(page.getByText("Changed after signing")).toBeVisible();
  const hours = page.getByRole("row", { name: /Hours/ });
  await expect(hours.getByRole("cell", { name: "6 h", exact: true })).toBeVisible();
  await expect(hours.getByRole("cell", { name: "9 h", exact: true })).toBeVisible();
  await expectNoSeriousA11yViolations(page, "A5 changed");
});

test("J7 student revokes the link; /verify/{slug} shows Revoked", async ({ page }, testInfo) => {
  const { description } = await setUp(page, testInfo, "Timed lift queues at noon");
  const slug = await selectAndSign(page, description);

  await page.getByRole("button", { name: "Revoke link" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Revoke your portfolio link?" });
  await expectNoSeriousA11yViolations(page, "C8 revoke dialog");
  await dialog.getByRole("button", { name: "Revoke link" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Your link is revoked.", { exact: false })).toBeVisible();

  await page.goto(`/verify/${slug}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "This link was revoked by the student" }),
  ).toBeVisible();
  await expect(page.getByText("Link revoked")).toBeVisible();
  await expectNoSeriousA11yViolations(page, "A5 revoked");

  await page.goto(`/p/${slug}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "This link was revoked by the student" }),
  ).toBeVisible();
});

test("F10 student reads notifications and marks all as read", async ({ page }, testInfo) => {
  await setUp(page, testInfo, "Logged printer queue lengths");
  await page.goto("/student/portfolio");

  if (testInfo.project.name === "desktop") {
    await page.getByRole("button", { name: /^Notifications, \d+ unread$/ }).click();
    const menu = page.getByRole("dialog", { name: "Notifications" });
    await expect(menu.getByText(/verified and signed/).first()).toBeVisible();
    await expectNoSeriousA11yViolations(page, "G1 dropdown");
    await menu.getByRole("button", { name: "Mark all as read" }).click();
    await expect(page.getByRole("button", { name: "Notifications", exact: true })).toBeVisible();
    await expect(menu.getByRole("button", { name: "Mark all as read" })).toBeHidden();
  } else {
    await page.getByRole("link", { name: /^Notifications, \d+ unread$/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Notifications" })).toBeVisible();
    await expect(page.getByText(/verified and signed/).first()).toBeVisible();
    await expectNoSeriousA11yViolations(page, "G1 page");
    await page.getByRole("button", { name: "Mark all as read" }).click();
    await expect(page.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();
  }
});
