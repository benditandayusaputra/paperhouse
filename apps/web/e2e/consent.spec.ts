import { expect, test } from "@playwright/test";
import { apiCall, jakartaDate } from "./support/api";
import { signInAs } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";

test("F8 owner opens a session, an informant agrees and withdraws", async ({
  page,
  baseURL,
}, testInfo) => {
  const stamp = `${testInfo.project.name} ${Date.now()}`;
  const projectTitle = `Campus commute interviews ${stamp}`;
  const topic = `Commute routes ${stamp}`;
  const place = `Room 3.12, Faculty of Computing ${stamp}`;

  await signInAs(page, "owner");
  const project = await apiCall<{ id: string }>(page, "POST", "/owner/projects", {
    title: projectTitle,
    abstract: "We interview students about how they travel to campus.",
  });
  await apiCall(page, "POST", `/owner/projects/${project.id}/needs`, {
    type: "informant",
    title: "Students who commute",
    informantTarget: 10,
    sessionMinutes: 45,
    informantMode: "onsite",
  });
  await apiCall(page, "POST", `/owner/projects/${project.id}/publish`);

  await page.goto("/owner/sessions");
  await page.getByLabel("Project").selectOption({ label: projectTitle });
  await expect(page.getByRole("heading", { name: "No sessions yet" })).toBeVisible();
  await expectNoSeriousA11yViolations(page, "E2 owner");

  await page.getByRole("button", { name: "New session" }).click();
  await page.getByRole("textbox", { name: "Topic" }).fill(topic);
  await page.getByRole("textbox", { name: "Place", exact: true }).fill(place);
  await page.getByLabel("Starts (WIB)").fill(`${jakartaDate(7)}T10:00`);
  await page.getByLabel("Ends (WIB)").fill(`${jakartaDate(7)}T10:45`);
  await page.getByRole("textbox", { name: "Why we are asking" }).fill("We plan shuttle routes.");
  await page.getByRole("textbox", { name: "What we record" }).fill("Your answers, as notes.");
  await page.getByRole("textbox", { name: "How long we keep it" }).fill("Until next year.");
  await page.getByRole("textbox", { name: "Your rights" }).fill("Stop at any time.");
  await page.getByRole("textbox", { name: "Consent version" }).fill("v1.2");
  await page.getByLabel("Keep records until").fill(jakartaDate(120));
  await page.getByRole("button", { name: "Save session" }).click();

  const row = page.getByRole("row").filter({ hasText: topic });
  await expect(row.getByText("Draft")).toBeVisible();
  await row.getByRole("button", { name: "Open" }).click();
  await expect(row.getByText("Open", { exact: true })).toBeVisible();
  const consentPath = await row.getByRole("link", { name: "Consent page" }).getAttribute("href");
  expect(consentPath).toMatch(/^\/consent\//);

  await page.context().clearCookies();
  await page
    .context()
    .addCookies([{ name: "ph_locale", value: "en", url: new URL("/", baseURL).href }]);
  await page.goto(consentPath!);
  await expect(page.getByRole("heading", { level: 1, name: topic })).toBeVisible();
  await expect(page.getByText("We plan shuttle routes.")).toBeVisible();
  await expect(page.getByText(place)).toHaveCount(0);
  await expect(page.getByText("10:00")).toHaveCount(0);
  await expectNoSeriousA11yViolations(page, "E2 consent");

  const agree = page.getByRole("button", { name: "I agree" });
  await expect(agree).toBeDisabled();
  await page.getByRole("checkbox", { name: /I agree to take part/ }).check();
  await agree.click();

  await expect(page.getByText("Thank you. Your consent is recorded.")).toBeVisible();
  await expect(page.getByText("INF-01")).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Add to calendar" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.ics$/);
  const ics = await (await download.createReadStream()).toArray();
  expect(Buffer.concat(ics).toString()).toContain("BEGIN:VEVENT");
  await expect(page.getByRole("link", { name: "Google Calendar" })).toHaveAttribute(
    "href",
    /calendar\.google\.com/,
  );
  await expect(page.getByText(place)).toBeVisible();
  const receiptUrl = await page
    .getByRole("textbox", { name: "Your private receipt link" })
    .inputValue();
  expect(receiptUrl).toMatch(/\/consent\/receipt\/[A-Za-z0-9_-]{43}$/);
  await expectNoSeriousA11yViolations(page, "E2 agreed");

  await page.goto(new URL(receiptUrl).pathname);
  await expect(page.getByText(place)).toBeVisible();
  await page.getByRole("button", { name: "Withdraw consent" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Withdraw consent" }).click();
  await expect(page.getByRole("heading", { name: "You have withdrawn" })).toBeVisible();
  await expect(page.getByText(place)).toHaveCount(0);
  await expectNoSeriousA11yViolations(page, "E2 withdrawn");

  await signInAs(page, "owner");
  await page.goto("/owner/sessions");
  await page.getByLabel("Project").selectOption({ label: projectTitle });
  const records = page.getByRole("region", { name: "Consent records" });
  const record = records.getByRole("row").filter({ hasText: "INF-01" });
  await expect(record.getByText("Withdrawn")).toBeVisible();
  await expect(record).toContainText(topic);
  await expectNoSeriousA11yViolations(page, "E2 owner records");
});
