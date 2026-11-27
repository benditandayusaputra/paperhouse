import { expect, test, type Page } from "@playwright/test";
import { englishAssistantDraft } from "../src/mocks/handlers/paste";
import { apiCall, jakartaDate } from "./support/api";
import { signInAs } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";

const sample =
  "Looking for 1 research assistant (software) for our low-cost air quality sensor project. Arduino and basic Python needed. Around 4 hours a week for 6 weeks, onsite at the IoT lab. Apply by 5 Sept. DM Fajar 0812-3456-7890.";
const drafts = "**/api/v1/owner/projects/*/paste-drafts";

async function freshProject(page: Page, name: string) {
  await signInAs(page, "owner");
  return apiCall<{ id: string }>(page, "POST", "/owner/projects", {
    title: `Air quality sensors ${name} ${Date.now()}`,
    abstract: "We build low-cost air quality sensors for campus labs.",
  });
}

test("F7 owner pastes a message, confirms AI-drafted fields and publishes the need", async ({
  page,
}, testInfo) => {
  const project = await freshProject(page, testInfo.project.name);
  await page.route(drafts, (route) =>
    route.fulfill({ json: { data: englishAssistantDraft(jakartaDate(30)) } }),
  );

  await page.goto(`/owner/projects/${project.id}/edit?step=2`);
  await page.getByRole("link", { name: "Paste a message" }).click();
  await expect(page).toHaveURL(new RegExp(`/owner/projects/${project.id}/paste$`));
  await expect(page.getByRole("heading", { level: 1, name: "Paste to post" })).toBeVisible();

  await page
    .getByRole("textbox", { name: "Paste the recruitment message you already sent on WhatsApp" })
    .fill(sample);
  await page.getByRole("button", { name: "Draft with AI" }).click();

  await expect(page.getByRole("heading", { name: "Drafted need" })).toBeVisible();
  await expect(page.getByText("AI-drafted", { exact: true })).toHaveCount(8);
  const redacted = page.getByText(/DM Fajar \.$/);
  await expect(redacted).toBeVisible();
  await expect(redacted).not.toContainText("0812");
  await expect(page.getByRole("textbox", { name: "Role title" })).toHaveValue(
    "Research assistant, sensor software",
  );

  const publish = page.getByRole("button", { name: "Publish" });
  await expect(publish).toBeDisabled();
  await expectNoSeriousA11yViolations(page, "E1");

  const confirms = page.getByRole("checkbox", { name: /^Confirm/ });
  await expect(confirms).toHaveCount(8);
  for (const box of await confirms.all()) {
    await expect(publish).toBeDisabled();
    await box.check();
  }
  await expect(page.getByText("8 of 8 fields confirmed")).toBeVisible();
  await expect(publish).toBeEnabled();

  await publish.click();
  await expect(page).toHaveURL(/\/edit\?step=2/);
  await expect(
    page.getByRole("list").filter({ hasText: "Research assistant, sensor software" }),
  ).toBeVisible();
});

test("F7 shows the error state when Gemini fails", async ({ page }, testInfo) => {
  const project = await freshProject(page, testInfo.project.name);
  await page.route(drafts, (route) =>
    route.fulfill({
      status: 502,
      json: {
        error: {
          code: "upstream_failed",
          message: "The drafting service did not answer.",
          requestId: "e2e",
        },
      },
    }),
  );

  await page.goto(`/owner/projects/${project.id}/paste`);
  await page
    .getByRole("textbox", { name: "Paste the recruitment message you already sent on WhatsApp" })
    .fill(sample);
  await page.getByRole("button", { name: "Draft with AI" }).click();

  await expect(
    page.getByRole("alert").filter({ hasText: "Gemini could not draft this message" }),
  ).toContainText("Fill the fields yourself or try again.");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Fill the fields yourself" })).toHaveAttribute(
    "href",
    `/owner/projects/${project.id}/edit?step=2`,
  );
  await expectNoSeriousA11yViolations(page, "E1 error");
});
