import { expect, test } from "@playwright/test";
import { apiCall, jakartaDate } from "./support/api";
import { signInAs } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";

test("F9 owner sets a funding goal, an anonymous supporter pledges, the owner sees the supporter", async ({
  page,
  baseURL,
}, testInfo) => {
  const stamp = `${testInfo.project.name} ${Date.now()}`;
  const projectTitle = `Campus water refill stations ${stamp}`;
  const needTitle = `Refill station sensors ${stamp}`;
  const goalTitle = `Flow sensors for refill stations ${stamp}`;

  await signInAs(page, "owner");
  const project = await apiCall<{ id: string }>(page, "POST", "/owner/projects", {
    title: projectTitle,
    abstract: "We measure how often students refill bottles to place new stations.",
  });
  await apiCall(page, "POST", `/owner/projects/${project.id}/needs`, {
    type: "funds",
    title: needTitle,
    description: "Six flow sensors for the busiest refill stations.",
    fundsTarget: 1_000_000,
  });
  await apiCall(page, "POST", `/owner/projects/${project.id}/publish`);

  await page.goto("/owner/funding");
  await expect(page.getByRole("heading", { level: 1, name: "Funding goals" })).toBeVisible();
  await page.getByRole("combobox", { name: "Project" }).selectOption({ label: projectTitle });
  await expect(page.getByText("This funds need has no funding goal yet.")).toBeVisible();
  await page.getByRole("button", { name: "New goal" }).click();
  await page.getByRole("textbox", { name: "Goal title" }).fill(goalTitle);
  await page.getByRole("textbox", { name: "Target in rupiah" }).fill("1.000.000");
  await page.getByLabel("Open until").fill(jakartaDate(30));
  await page.getByRole("button", { name: "Create goal" }).click();

  const goal = page.getByRole("region", { name: goalTitle });
  await expect(goal.getByRole("heading", { name: goalTitle })).toBeVisible();
  await expect(goal.getByText("Simulation: no real money moves")).toBeVisible();
  await expect(goal.getByText("No supporters yet")).toBeVisible();
  await expectNoSeriousA11yViolations(page, "E3 owner");

  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Share goal" }).first().click();
  await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/pledge\//);
  const pledgeHref = await goal
    .getByRole("link", { name: "Preview pledge sheet" })
    .getAttribute("href");
  expect(pledgeHref).toMatch(/^\/projects\/[a-z0-9-]+\/pledge\/[0-9a-f-]+$/);

  await page.context().clearCookies();
  await page
    .context()
    .addCookies([{ name: "ph_locale", value: "en", url: new URL("/", baseURL).toString() }]);
  await page.goto(pledgeHref!);

  await expect(
    page.getByRole("heading", { level: 1, name: `Pledge to ${goalTitle}` }),
  ).toBeVisible();
  await expect(page.getByText("Simulation: no real money moves")).toBeVisible();
  const bar = page.getByRole("progressbar", { name: "Funding progress" });
  await expect(bar).toHaveAttribute("aria-valuenow", "0");

  await page.getByRole("button", { name: "Rp250.000", exact: true }).click();
  await page.getByRole("switch", { name: "Show me as anonymous on the public page" }).click();
  await page.getByRole("combobox", { name: "You are" }).selectOption({ label: "Lab" });
  await page
    .getByRole("textbox", { name: "Message (optional)" })
    .fill("Good luck with the sensors");
  await page.getByRole("button", { name: "Pledge Rp250.000 (simulation)" }).click();
  await expect(page.getByText("Confirm that this pledge is a simulation.")).toBeVisible();
  await expectNoSeriousA11yViolations(page, "E3 pledge");

  await page.getByRole("checkbox", { name: /I understand this is a simulation/ }).check();
  await page.getByRole("button", { name: "Pledge Rp250.000 (simulation)" }).click();

  await expect(
    page.getByRole("status").filter({ hasText: "Thank you for your pledge" }),
  ).toBeVisible();
  await expect(bar).toHaveAttribute("aria-valuenow", "25");
  await expect(page.getByText("1 supporter", { exact: true })).toBeVisible();
  await expect(page.getByText("Simulation: no real money moves")).toBeVisible();

  await signInAs(page, "owner");
  await page.goto("/owner/funding");
  await page.getByRole("combobox", { name: "Project" }).selectOption({ label: projectTitle });
  const supporters = page.getByRole("region", { name: "Supporters" });
  const row = supporters.getByRole("row").filter({ hasText: "Anonymous" });
  await expect(row).toContainText("Lab");
  await expect(row).toContainText("Rp250.000");
  await expect(row).toContainText("Good luck with the sensors");
  await expect(page.getByRole("region", { name: goalTitle }).getByText("25%")).toBeVisible();
});
