import type { Page } from "@playwright/test";
import { signInAs, type Persona } from "./auth";

const apiURL = process.env.E2E_API_URL ?? "";
const day = 24 * 60 * 60 * 1000;
const jakartaOffset = 7 * 60 * 60 * 1000;

export const owner = "Dr. Rina Kartika";
export const student = "Nadia Putri";

export function jakartaDate(daysFromToday = 0) {
  return new Date(Date.now() + jakartaOffset + daysFromToday * day).toISOString().slice(0, 10);
}

export async function apiCall<T>(
  page: Page,
  method: "GET" | "POST" | "PUT",
  path: string,
  data?: unknown,
): Promise<T> {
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

export async function publishAssistantNeed(page: Page, stamp: string) {
  const projectTitle = `Library seat use study ${stamp}`;
  const needTitle = `Research assistant, seat counts ${stamp}`;
  await signInAs(page, "owner");
  const project = await apiCall<{ id: string }>(page, "POST", "/owner/projects", {
    title: projectTitle,
    abstract: "We count library seats at peak hours to plan quiet zones.",
  });
  const need = await apiCall<{ id: string }>(page, "POST", `/owner/projects/${project.id}/needs`, {
    type: "assistant",
    title: needTitle,
    creditRoles: ["investigation", "data_curation"],
    skills: ["Survey design", "Python"],
    hoursPerWeek: 6,
    durationWeeks: 8,
    slots: 1,
    workMode: "both",
    applyBy: jakartaDate(30),
    recognition: { acknowledgement: true, certificate: false },
  });
  await apiCall(page, "POST", `/owner/projects/${project.id}/publish`);
  return { projectTitle, needTitle, needId: need.id };
}

export async function applyAsStudent(page: Page, needId: string, persona: Persona = "student") {
  await signInAs(page, persona);
  return apiCall<{ id: string }>(page, "POST", `/needs/${needId}/applications`, {
    motivation:
      "I counted seats for a campus survey last term and cleaned the data in Python, so I can help.",
    hoursPerWeek: 6,
    availableFrom: jakartaDate(-30),
    preferredDays: ["weekdays"],
    shareProfile: true,
  });
}

export async function decide(page: Page, applicationId: string, action: "shortlist" | "accept") {
  await signInAs(page, "owner");
  return apiCall<{ agreementId?: string }>(
    page,
    "POST",
    `/owner/applications/${applicationId}/decision`,
    { action },
  );
}

export async function activeAgreement(
  page: Page,
  stamp: string,
  startDaysAgo: number,
  persona: Persona = "student",
) {
  const need = await publishAssistantNeed(page, stamp);
  const application = await applyAsStudent(page, need.needId, persona);
  const { agreementId } = await decide(page, application.id, "accept");
  if (!agreementId) throw new Error("accepting the application did not create an agreement");
  await apiCall(page, "PUT", `/owner/agreements/${agreementId}/draft`, {
    roles: [
      { role: "investigation", degree: "lead" },
      { role: "data_curation", degree: "equal" },
    ],
    hoursPerWeek: 6,
    startDate: jakartaDate(-startDaysAgo),
    endDate: jakartaDate(-startDaysAgo + 55),
    recognition: { acknowledgement: true, certificate: false },
  });
  await apiCall(page, "POST", `/owner/agreements/${agreementId}/send`, { version: 1 });
  await signInAs(page, persona);
  await apiCall(page, "POST", `/student/agreements/${agreementId}/approve`, { version: 1 });
  return { ...need, agreementId };
}

export async function verifiedEntry(
  page: Page,
  agreementId: string,
  description: string,
  persona: Persona = "student",
) {
  await signInAs(page, persona);
  const entry = await apiCall<{ id: string }>(
    page,
    "POST",
    `/student/agreements/${agreementId}/entries`,
    { workDate: jakartaDate(-14), minutes: 360, role: "investigation", description, submit: true },
  );
  await signInAs(page, "owner");
  await apiCall(page, "POST", `/owner/entries/${entry.id}/verify`);
  await signInAs(page, persona);
  return entry.id;
}
