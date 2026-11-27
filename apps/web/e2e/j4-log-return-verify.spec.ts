import { expect, test } from "@playwright/test";
import { signInAs } from "./support/auth";
import { activeAgreement, apiCall, jakartaDate, owner, student } from "./support/api";
import { expectNoSeriousA11yViolations } from "./support/axe";

test("J4 student logs a week, owner returns with a note, student resubmits, owner verifies", async ({
  page,
}, testInfo) => {
  const stamp = `${testInfo.project.name} ${Date.now()}`;
  const { agreementId } = await activeAgreement(page, stamp, 21);
  const description = `Counted seats on floors 2 and 3 at noon ${stamp}`;
  const logbook = `/student/logbook?agreement=${agreementId}`;

  await page.goto(logbook);
  await expect(page.getByRole("heading", { name: "No entries yet" })).toBeVisible();
  await expectNoSeriousA11yViolations(page, "C7 empty");
  await page.getByRole("button", { name: "Log your first week" }).click();
  const form = page.getByRole("form", { name: "New entry" });
  await form.getByLabel("Date", { exact: true }).fill(jakartaDate(0));
  await form.getByRole("spinbutton", { name: "Hours" }).fill("3");
  await form.getByLabel("Agreed role", { exact: true }).selectOption("investigation");
  await form.getByRole("textbox", { name: "What did you do?" }).fill(description);
  await form.getByRole("button", { name: "Submit entry" }).click();
  await expect(page.getByText(`Waiting for ${owner} to verify.`)).toBeVisible();
  await expect(page.getByText(description)).toHaveCount(2);
  await expectNoSeriousA11yViolations(page, "C7");

  await signInAs(page, "owner");
  await page.goto("/owner/verify");
  const card = page.getByRole("article").filter({ hasText: description });
  await expect(card).toBeVisible();
  await expectNoSeriousA11yViolations(page, "D6");
  await card.getByRole("button", { name: "Return" }).click();
  await card
    .getByRole("textbox", { name: "Note to Nadia (required to return)" })
    .fill("Please add the seat count sheet.");
  await card.getByRole("button", { name: "Return with note" }).click();
  await expect(card).toBeHidden();

  await signInAs(page, "student");
  await page.goto(logbook);
  await expect(page.getByText("“Please add the seat count sheet.”")).toBeVisible();
  await page.getByRole("button", { name: "Edit entry" }).click();
  const edit = page.getByRole("form", { name: /Edit week \d+/ });
  await edit.getByRole("spinbutton", { name: "Hours" }).fill("4");
  await edit
    .getByRole("textbox", { name: "What did you do?" })
    .fill(`${description}, sheet attached in the team folder`);
  await edit.getByRole("button", { name: "Resubmit for verification" }).click();
  await expect(page.getByText(`Waiting for ${owner} to verify.`)).toBeVisible();

  await signInAs(page, "owner");
  await page.goto("/owner/verify");
  const resubmitted = page.getByRole("article").filter({ hasText: description });
  await expect(resubmitted.getByText("4 h", { exact: true })).toBeVisible();
  await resubmitted.click();
  await page.keyboard.press("v");
  const toast = page.getByRole("status").filter({ hasText: `verified and signed for ${student}` });
  await expect(toast).toBeVisible();
  await expect(resubmitted).toBeHidden();
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(resubmitted).toBeVisible();

  const verified = page.waitForResponse(
    (res) => /\/owner\/entries\/[0-9a-f-]+\/verify$/.test(res.url()) && res.status() === 200,
    { timeout: 15_000 },
  );
  await resubmitted.getByRole("button", { name: "Verify" }).click();
  await verified;

  await signInAs(page, "student");
  await page.goto(logbook);
  await expect(page.getByText(new RegExp(`Verified by ${owner} on`))).toBeVisible();
});

test("F5.4 owner selects two entries and verifies them in bulk", async ({ page }, testInfo) => {
  const stamp = `${testInfo.project.name} ${Date.now()}`;
  const { agreementId } = await activeAgreement(page, stamp, 21);
  const descriptions = [-14, -7].map((days) => ({ days, text: `Bulk week ${days} ${stamp}` }));
  for (const { days, text } of descriptions) {
    await apiCall(page, "POST", `/student/agreements/${agreementId}/entries`, {
      workDate: jakartaDate(days),
      minutes: 180,
      role: "investigation",
      description: text,
      submit: true,
    });
  }

  await signInAs(page, "owner");
  await page.goto("/owner/verify");
  for (const { text } of descriptions) {
    const card = page.getByRole("article").filter({ hasText: text });
    await card.getByRole("checkbox", { name: /^Select / }).check();
  }
  await expect(page.getByText("2 selected")).toBeVisible();
  await page.getByRole("button", { name: "Verify selected" }).click();
  await expect(page.getByText("2 entries verified and signed.")).toBeVisible();
  for (const { text } of descriptions) {
    await expect(page.getByRole("article").filter({ hasText: text })).toBeHidden();
  }
});
