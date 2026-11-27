import { expect, test } from "@playwright/test";
import { apiCall, jakartaDate } from "./support/api";
import { signInAs } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

test("owner adds an optional cover photo that shows on the public page and in link previews", async ({
  page,
}) => {
  const stamp = `${test.info().project.name} ${Date.now()}`;
  await signInAs(page, "owner");
  const project = await apiCall<{ id: string }>(page, "POST", "/owner/projects", {
    title: `Campus garden pollinators ${stamp}`,
    abstract: "We count bees and butterflies in the campus garden every week.",
  });
  await apiCall(page, "POST", `/owner/projects/${project.id}/needs`, {
    type: "assistant",
    title: "Field counter",
    creditRoles: ["investigation"],
    skills: ["Field work"],
    hoursPerWeek: 4,
    durationWeeks: 6,
    slots: 1,
    workMode: "onsite",
    applyBy: jakartaDate(20),
    recognition: { acknowledgement: true, certificate: false },
  });

  await page.goto(`/owner/projects/${project.id}/edit?step=1`);
  await page.getByLabel("Add a cover photo").setInputFiles({
    name: "garden.png",
    mimeType: "image/png",
    buffer: png,
  });
  await expect(page.getByRole("button", { name: "Remove cover" })).toBeVisible();
  await expectNoSeriousA11yViolations(page, "D3 cover");

  const published = await apiCall<{ slug: string }>(
    page,
    "POST",
    `/owner/projects/${project.id}/publish`,
  );
  await page.goto(`/owner/projects/${project.id}`);
  await expect(page.getByRole("img", { name: /^Cover photo of Campus garden/ })).toBeVisible();
  await page.goto(`/projects/${published.slug}?preview=1`);
  await expect(page.getByRole("img", { name: /^Cover photo of Campus garden/ })).toBeVisible();
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    new RegExp(`/api/v1/public/projects/${published.slug}/cover\\?v=`),
  );
});
