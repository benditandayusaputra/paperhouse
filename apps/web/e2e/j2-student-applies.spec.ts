import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";

const apiURL = process.env.E2E_API_URL ?? "";

function isoDateFromToday(days: number) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

async function call<T>(page: Page, method: "POST", path: string, data?: unknown): Promise<T> {
  const csrf = (await page.context().cookies(apiURL || undefined)).find(
    (c) => c.name === "ph_csrf",
  )?.value;
  const res = await page.request.fetch(`${apiURL}/api/v1${path}`, {
    method,
    data,
    headers: csrf ? { "X-CSRF-Token": csrf } : {},
  });
  if (!res.ok()) throw new Error(`${method} ${path} answered ${res.status()} ${await res.text()}`);
  return (await res.json()).data as T;
}

async function publishAssistantNeed(page: Page, stamp: string) {
  const projectTitle = `Campus canteen queue study ${stamp}`;
  const needTitle = `Research assistant, queue counts ${stamp}`;
  await signInAs(page, "owner");
  const project = await call<{ id: string; slug: string }>(page, "POST", "/owner/projects", {
    title: projectTitle,
    abstract: "We time canteen queues at lunch to plan extra counters.",
  });
  const need = await call<{ id: string }>(page, "POST", `/owner/projects/${project.id}/needs`, {
    type: "assistant",
    title: needTitle,
    creditRoles: ["investigation"],
    skills: ["Survey design", "Python"],
    hoursPerWeek: 6,
    durationWeeks: 8,
    slots: 1,
    workMode: "both",
    applyBy: isoDateFromToday(30),
    recognition: { acknowledgement: true, certificate: false },
  });
  await call(page, "POST", `/owner/projects/${project.id}/publish`);
  return { projectTitle, needTitle, needId: need.id, slug: project.slug };
}

const motivation =
  "I ran two campus surveys last semester and cleaned the results in Python, so I can help count queues.";

test("J2 student finds a need on Explore, sees the match and applies", async ({
  page,
}, testInfo) => {
  const { projectTitle, needTitle, slug } = await publishAssistantNeed(
    page,
    `${testInfo.project.name} ${Date.now()}`,
  );

  await signInAs(page, "student");
  await page.goto(`/projects/${slug}`);
  await expect(page).toHaveURL(new RegExp(`/student/projects/${slug}$`));
  await page.goto("/student/explore");
  const search = page.getByRole("searchbox", { name: "Search needs" });
  await search.fill(projectTitle);
  await search.press("Enter");

  const card = page.getByRole("article").filter({ hasText: projectTitle });
  await expect(card.getByRole("heading", { name: needTitle })).toBeVisible();
  await expect(card.getByText(/\d+% skill match/)).toBeVisible();
  await expectNoSeriousA11yViolations(page, "C2");

  await card.getByRole("link", { name: `Details: ${needTitle}` }).click();
  await expect(page).toHaveURL(new RegExp(`/student/projects/${slug}`));
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/student\/explore\?/);

  await card.getByRole("link", { name: `Apply: ${needTitle}` }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText(projectTitle)).toBeVisible();
  await expectNoSeriousA11yViolations(page, "C4");
  await sheet.getByRole("textbox", { name: "Motivation" }).fill(motivation);
  await sheet.getByRole("checkbox", { name: /Share my profile/ }).check();
  await sheet.getByRole("button", { name: "Submit application" }).click();
  await expect(sheet.getByRole("status").filter({ hasText: "Application sent" })).toBeVisible();

  await sheet.getByRole("link", { name: "View my applications" }).click();
  await expect(page).toHaveURL(/\/student\/applications/);
  const application = page.getByRole("article", { name: needTitle });
  await expect(application.getByText("Submitted").first()).toBeVisible();
  await expect(application.getByRole("button", { name: "Withdraw" })).toBeVisible();
  await expectNoSeriousA11yViolations(page, "C5");
});

test("J2 owner accepts on D4 and the student sees Accepted", async ({ page }, testInfo) => {
  const { needTitle, needId } = await publishAssistantNeed(
    page,
    `${testInfo.project.name} ${Date.now()}`,
  );

  await signInAs(page, "student");
  await call(page, "POST", `/needs/${needId}/applications`, {
    motivation,
    hoursPerWeek: 6,
    availableFrom: isoDateFromToday(7),
    preferredDays: ["weekdays"],
    shareProfile: true,
  });

  await signInAs(page, "owner");
  await page.goto(`/owner/applicants?need=${needId}`);
  const waiting = page.getByRole("table", { name: "Waiting for your decision" });
  await expect(waiting.getByRole("checkbox", { name: "Select Nadia Putri" })).toBeVisible();
  await page.getByRole("button", { name: "Nadia Putri" }).click();
  const panel = page.getByRole("dialog", { name: "Nadia Putri" });
  await expect(panel.getByText("Shown after you accept")).toBeVisible();
  await expectNoSeriousA11yViolations(page, "D4");
  await panel.getByRole("button", { name: "Accept and draft agreement" }).click();
  await expect(panel.getByRole("link", { name: "Open agreement draft" })).toHaveAttribute(
    "href",
    /\/owner\/agreements\/[0-9a-f-]+/,
  );
  await expect(panel.getByRole("link", { name: /@/ })).toBeVisible();
  await panel.getByRole("button", { name: "Close" }).click();
  const handled = page.getByRole("table", { name: "Already handled" });
  await expect(handled.getByRole("button", { name: "Nadia Putri" })).toBeVisible();
  await expect(handled.getByRole("checkbox")).toHaveCount(0);

  await signInAs(page, "student");
  await page.goto("/student/applications?tab=active");
  const application = page.getByRole("article", { name: needTitle });
  await expect(application.getByText("Accepted").first()).toBeVisible();
  await expect(application.getByText("Next: review the Research Agreement.")).toBeVisible();
  await expect(application.getByRole("link", { name: "Review agreement" })).toBeVisible();
});
