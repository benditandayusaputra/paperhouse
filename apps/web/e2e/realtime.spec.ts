import { expect, test } from "@playwright/test";
import { applyAsStudent, decide, publishAssistantNeed } from "./support/api";
import { signInAs } from "./support/auth";

test("F10 a new notification reaches the bell without a reload", async ({ page, browser }) => {
  const mobile = test.info().project.name.includes("mobile");
  const persona = mobile ? "both" : "student";
  const stamp = `${test.info().project.name} ${Date.now()}`;
  const ownerContext = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const owner = await ownerContext.newPage();
  const { needId } = await publishAssistantNeed(owner, stamp);
  const application = await applyAsStudent(page, needId, persona);

  await signInAs(page, persona);
  await page.goto(mobile ? "/student/applications" : "/student");
  const bell = page.getByRole(mobile ? "link" : "button", { name: /^Notifications/ });
  await expect(bell).toBeVisible();
  const before = (await bell.getAttribute("aria-label")) ?? "";
  const unread = (label: string) => Number(label.match(/(\d+) unread/)?.[1] ?? 0);

  await decide(owner, application.id, "shortlist");
  await expect
    .poll(async () => unread((await bell.getAttribute("aria-label")) ?? ""), { timeout: 10_000 })
    .toBeGreaterThan(unread(before));
  await ownerContext.close();
});
