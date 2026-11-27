import type { Page } from "@playwright/test";

export type Persona = "student" | "owner" | "admin" | "both";

const apiURL = process.env.E2E_API_URL;

async function csrfToken(page: Page): Promise<string> {
  const find = async () =>
    (await page.context().cookies(apiURL)).find((c) => c.name === "ph_csrf")?.value;
  const existing = await find();
  if (existing) return existing;
  await page.request.get(`${apiURL ?? ""}/api/v1/config`);
  const token = await find();
  if (!token)
    throw new Error("signInAs: the API did not set the ph_csrf cookie on GET /api/v1/config");
  return token;
}

export async function signInAs(page: Page, persona: Persona): Promise<void> {
  const res = await page.request.post(`${apiURL ?? ""}/api/v1/auth/demo`, {
    data: { persona },
    headers: { "X-CSRF-Token": await csrfToken(page) },
  });
  if (res.status() !== 200) {
    throw new Error(
      `signInAs(${persona}): POST /api/v1/auth/demo answered ${res.status()} ${await res.text()}`,
    );
  }
}
