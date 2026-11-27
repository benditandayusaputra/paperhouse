import { expect, test } from "@playwright/test";
import { signInAs } from "./support/auth";
import { applyAsStudent, decide, jakartaDate, publishAssistantNeed, student } from "./support/api";
import { expectNoSeriousA11yViolations } from "./support/axe";

test("J3 owner drafts and sends, student requests a change, owner sends v2, both see Active v2", async ({
  page,
}, testInfo) => {
  const { needId } = await publishAssistantNeed(page, `${testInfo.project.name} ${Date.now()}`);
  const application = await applyAsStudent(page, needId);
  await decide(page, application.id, "shortlist");

  await page.goto(`/owner/applicants?need=${needId}`);
  await page.getByRole("button", { name: student }).click();
  const panel = page.getByRole("dialog", { name: student });
  await panel.getByRole("button", { name: "Accept and draft agreement" }).click();
  await panel.getByRole("link", { name: "Open agreement draft" }).click();
  await expect(page).toHaveURL(/\/owner\/agreements\/[0-9a-f-]+$/);
  const agreementPath = new URL(page.url()).pathname;
  const agreementId = agreementPath.split("/").pop();

  await expect(page.getByText("Draft of version 1")).toBeVisible();
  await expectNoSeriousA11yViolations(page, "D5");
  await page.getByRole("spinbutton", { name: "Hours per week" }).fill("8");
  await page.getByLabel("Start", { exact: true }).fill(jakartaDate(7));
  await page.getByLabel("End", { exact: true }).fill(jakartaDate(62));
  const preview = page.getByRole("article", { name: "Research Agreement" });
  await expect(preview.getByText("8 h/week")).toBeVisible();
  await page.getByRole("button", { name: "Send for approval" }).click();
  await expect(page.getByText(`Version 1 sent to ${student}`)).toBeVisible();

  await signInAs(page, "student");
  await page.goto(`/student/agreements/${agreementId}`);
  await expect(page.getByText("Awaiting your approval")).toBeVisible();
  await expectNoSeriousA11yViolations(page, "C6");
  await page.goto(`/student/logbook?agreement=${agreementId}`);
  await expect(page.getByText("Agreement not active yet")).toBeVisible();
  await page.goto(`/student/agreements/${agreementId}`);
  await page.getByRole("button", { name: "Request change" }).click();
  const dialog = page.getByRole("dialog", { name: "Request a change" });
  await dialog
    .getByRole("textbox", { name: "What should change?" })
    .fill("Can we lower it to 6 h during midterms?");
  await dialog.getByRole("button", { name: "Send request" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Change requested").first()).toBeVisible();

  await signInAs(page, "owner");
  await page.goto(agreementPath);
  await expect(page.getByText(`${student} requested a change`)).toBeVisible();
  await expect(page.getByText("Draft of version 2")).toBeVisible();
  await page.getByRole("spinbutton", { name: "Hours per week" }).fill("6");
  await expect(page.getByText("Changed in v2, was 8 h/week")).toBeVisible();
  await page.getByRole("button", { name: "Send for approval" }).click();
  await expect(page.getByText(`Version 2 sent to ${student}`)).toBeVisible();

  await signInAs(page, "student");
  await page.goto(`/student/agreements/${agreementId}`);
  await expect(page.getByRole("heading", { name: "What changed in v2" })).toBeVisible();
  await expect(page.getByText("8 h/week", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Approve version 2" }).click();
  await expect(page.getByText("Both sides approved version 2.")).toBeVisible();
  await expect(page.getByText("Active", { exact: true }).first()).toBeVisible();
  const studentHistory = page.getByRole("list").filter({ hasText: "Version 1 · 8 h/week" });
  await expect(studentHistory.getByText("Version 2 · 6 h/week")).toBeVisible();

  await signInAs(page, "owner");
  await page.goto(agreementPath);
  await expect(page.getByText("Both sides approved version 2")).toBeVisible();
  await expect(page.getByText("Active", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Version 1 · 8 h/week")).toBeVisible();
});
