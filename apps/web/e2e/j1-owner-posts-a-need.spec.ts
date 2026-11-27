import { expect, test } from "@playwright/test";
import { signInAs } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";

function isoDateFromToday(days: number) {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

test("J1 owner publishes a project and the public page shows the need", async ({
  page,
}, testInfo) => {
  const projectTitle = `Campus bike parking demand ${testInfo.project.name} ${Date.now()}`;
  const needTitle = "Research assistant, parking counts";

  await signInAs(page, "owner");
  await page.goto("/owner/projects/new");

  await page.getByRole("textbox", { name: "Project title" }).fill(projectTitle);
  await page
    .getByRole("textbox", { name: "Abstract" })
    .fill("We count bike parking use around campus to plan new racks.");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page).toHaveURL(/\/owner\/projects\/[0-9a-f-]+\/edit\?step=2/);
  await expect(page.getByRole("heading", { name: "Add a need" })).toBeVisible();
  await expectNoSeriousA11yViolations(page, "D3");

  await page.getByRole("textbox", { name: "Role title" }).fill(needTitle);
  await page.getByRole("button", { name: "Investigation" }).click();
  const skills = page.getByRole("textbox", { name: "Skills" });
  await skills.fill("Survey design");
  await skills.press("Enter");
  await page.getByLabel("Apply by").filter({ visible: true }).fill(isoDateFromToday(30));

  const preview = page.getByRole("complementary", { name: "Live preview" });
  await expect(preview.getByRole("heading", { name: needTitle })).toBeVisible();

  await page.getByRole("button", { name: "Save need" }).click();
  const needs = page.getByRole("list").filter({ hasText: needTitle });
  await expect(needs).toBeVisible();

  await page.getByRole("button", { name: "Publish project" }).click();
  await expect(page).toHaveURL(/edit\?step=3/);
  await expect(
    page.getByRole("status").filter({ hasText: "Your project is published" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Open project" }).click();
  await expect(page).toHaveURL(/\/owner\/projects\/[0-9a-f-]+$/);
  const ownerPage = page.url();
  await expect(page.getByRole("heading", { level: 1, name: projectTitle })).toBeVisible();
  await expect(page.getByRole("link", { name: `View applicants: ${needTitle}` })).toBeVisible();
  await expectNoSeriousA11yViolations(page, "D owner project");

  await page.getByRole("link", { name: "Public preview" }).click();
  await expect(page).toHaveURL(/\/projects\/campus-bike-parking-demand-[^/]+\?preview=1$/);
  await expect(page.getByText("Public preview. This is what visitors see.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: projectTitle })).toBeVisible();
  await expect(page.getByRole("heading", { name: needTitle })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in to apply" })).toBeVisible();
  await expectNoSeriousA11yViolations(page, "A2");

  const publicPage = page.url().replace("?preview=1", "");
  await page.getByRole("link", { name: "Back to the project" }).click();
  await expect(page).toHaveURL(ownerPage);
  await page.goto(publicPage);
  await expect(page).toHaveURL(ownerPage);
});
