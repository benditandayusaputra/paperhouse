import { expect, test, type Page } from "@playwright/test";
import { signInAs, type Persona } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";

const screens: { persona?: Persona; paths: string[] }[] = [
  {
    paths: [
      "/",
      "/signin",
      "/verify",
      "/projects/does-not-exist",
      "/p/nadia-putri-7f3k9q",
      "/verify/nadia-putri-7f3k9q",
      "/403",
    ],
  },
  {
    persona: "student",
    paths: [
      "/student",
      "/student/explore",
      "/student/applications",
      "/student/agreements",
      "/student/logbook",
      "/student/portfolio",
      "/notifications",
      "/profile",
    ],
  },
  {
    persona: "owner",
    paths: [
      "/owner",
      "/owner/projects",
      "/owner/projects/019a0000-0000-7000-8001-000000000101",
      "/owner/projects/new",
      "/owner/applicants",
      "/owner/agreements",
      "/owner/verify",
    ],
  },
  { persona: "admin", paths: ["/admin", "/admin/domains", "/admin/users", "/admin/audit"] },
];

async function expectNoHorizontalScroll(page: Page, path: string) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, `${path} is wider than the viewport`).toBeLessThanOrEqual(clientWidth);
}

for (const theme of ["light", "dark"] as const)
  for (const group of screens) {
    test(`F12 screens fit the viewport and pass axe: ${group.persona ?? "public"}, ${theme}`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await page.addInitScript((t) => localStorage.setItem("ph-theme", t), theme);
      if (group.persona) await signInAs(page, group.persona);
      for (const path of group.paths) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
        if (!path.includes("does-not-exist") && path !== "/403") {
          await expect(
            page.getByText(/^Error 40[34]$/),
            `${path} must not be an error page`,
          ).toHaveCount(0);
        }
        await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
        await expectNoHorizontalScroll(page, path);
        await expectNoSeriousA11yViolations(page, `${path} (${theme})`);
      }
    });
  }
