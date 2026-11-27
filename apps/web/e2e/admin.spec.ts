import { expect, test } from "@playwright/test";
import { signInAs } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";

test.describe("F11 admin", () => {
  test.beforeEach(async ({ page }) => {
    await signInAs(page, "admin");
  });

  test("F11.1 add a domain, then remove it with typed confirmation", async ({ page }) => {
    const domain = `lab-${test.info().project.name}-${Date.now().toString(36)}.demo.ac.id`;
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
    await page.goto("/admin/domains");
    await expect(page.getByRole("heading", { name: "Campus domains", level: 1 })).toBeVisible();
    await expect(page.getByRole("cell", { name: "student.demo.ac.id", exact: true })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Blocked sign-in attempts, last 7 days" }),
    ).toBeVisible();
    await expectNoSeriousA11yViolations(page, "F1");

    await page.getByLabel("Domain", { exact: true }).fill(domain);
    await page.getByRole("group", { name: "Who uses it" }).getByText("Staff").click();
    await page.getByRole("button", { name: "Add domain" }).click();
    await expect(page.getByText(`${domain} can sign in now.`)).toBeVisible();
    const row = page.getByRole("row").filter({ hasText: domain });
    await expect(row.getByRole("cell", { name: "Staff" })).toBeVisible();

    await row.getByRole("button", { name: `Remove ${domain}` }).click();
    const dialog = page.getByRole("alertdialog", { name: `Remove ${domain}?` });
    await expect(dialog).toContainText("signed portfolio links stay valid");
    await expectNoSeriousA11yViolations(page, "F1 remove");
    await dialog.getByLabel("Type the domain to confirm").fill("lab");
    await dialog.getByRole("button", { name: "Remove domain" }).click();
    await expect(dialog.getByText("The domain does not match yet.")).toBeVisible();
    await dialog.getByLabel("Type the domain to confirm").fill(domain);
    await dialog.getByRole("button", { name: "Remove domain" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("cell", { name: domain, exact: true })).toBeHidden();
  });

  test("F11.3 audit log filters and the CSV export uses the same filters", async ({ page }) => {
    await page.goto("/admin/audit");
    await expect(page.getByRole("heading", { name: "Audit log", level: 1 })).toBeVisible();
    await expect(page.getByRole("table", { name: "Audit events" })).toBeVisible();
    await expectNoSeriousA11yViolations(page, "F2");

    await page.getByRole("button", { name: "Verified", exact: true }).click();
    await expect(page).toHaveURL(/action=verified/);
    const actions = page
      .getByRole("table", { name: "Audit events" })
      .locator("tbody tr td:nth-child(3)");
    await expect(actions.first()).toHaveText("Verified");
    expect(new Set(await actions.allTextContents())).toEqual(new Set(["Verified"]));

    const href = await page.getByRole("link", { name: "Export CSV" }).getAttribute("href");
    expect(href).toContain("action=verified");
    const csv = await page.request.get(href!);
    expect(csv.headers()["content-type"]).toContain("text/csv");
    const lines = (await csv.text()).trim().split("\n");
    expect(lines[0]).toBe("id,time,actor,action,subject_type,subject_id,record,hash");
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.slice(1).every((line) => line.split(",")[3] === "verified")).toBe(true);
  });

  test("F11.4 users list search", async ({ page }) => {
    await page.goto("/admin/users");
    await page.getByLabel("Search users").fill("nadia");
    await page.getByLabel("Search users").press("Enter");
    await expect(page).toHaveURL(/q=nadia/);
    await expect(page.getByRole("cell", { name: "Nadia Putri" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Dr. Rina Kartika" })).toBeHidden();
    await expectNoSeriousA11yViolations(page, "Users");
  });

  test("F11 students cannot open admin screens", async ({ page }) => {
    await signInAs(page, "student");
    await page.goto("/admin/domains");
    await expect(page).toHaveURL(/\/403$/);
  });
});

test("F1.7 profile edits and privacy toggles persist", async ({ page }) => {
  await signInAs(page, test.info().project.name.includes("mobile") ? "both" : "student");
  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "Profile and settings", level: 1 })).toBeVisible();
  await expectNoSeriousA11yViolations(page, "C9");

  const bio = page.getByLabel("Short bio");
  const original = await bio.inputValue();
  await bio.fill("Information Systems student working on campus mobility data.");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();

  await page.getByRole("tab", { name: "Privacy" }).click();
  await expect(page).toHaveURL(/tab=privacy/);
  await expect(page.getByLabel("Short bio")).toBeHidden();
  const email = page.getByRole("switch", { name: "Email notifications" });
  const before = await email.getAttribute("aria-checked");
  await email.click();
  await expect(email).not.toHaveAttribute("aria-checked", before!);
  await page.reload();
  await expect(page.getByRole("switch", { name: "Email notifications" })).not.toHaveAttribute(
    "aria-checked",
    before!,
  );
  await page.getByRole("switch", { name: "Email notifications" }).click();
  await page.getByRole("tab", { name: "Profile" }).click();
  await expect(page.getByLabel("Short bio")).toHaveValue(
    "Information Systems student working on campus mobility data.",
  );

  await page.getByLabel("Short bio").fill(original);
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();
});

test("F1.6 sign out from the account menu", async ({ page }) => {
  const mobile = test.info().project.name.includes("mobile");
  await signInAs(page, "admin");
  await page.goto("/admin/domains");
  await page.getByRole("button", mobile ? { name: "More" } : { name: /Yusuf Hakim/ }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/signin$/);
  await page.goto("/admin/domains");
  await expect(page).toHaveURL(/\/signin/);
});

test("F1.7 upload and remove a profile photo", async ({ page }) => {
  await signInAs(page, test.info().project.name.includes("mobile") ? "both" : "student");
  await page.goto("/profile");
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64",
  );
  await page.getByLabel(/Upload photo|Change photo/).setInputFiles({
    name: "me.png",
    mimeType: "image/png",
    buffer: png,
  });
  await expect(page.getByRole("button", { name: "Remove photo" })).toBeVisible();
  await expect(page.locator("#profile img")).toHaveAttribute("src", /\/api\/v1\/files\//);
  await page.getByRole("button", { name: "Remove photo" }).click();
  await expect(page.getByRole("button", { name: "Remove photo" })).toBeHidden();
});
