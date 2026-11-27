import { setupServer } from "msw/node";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { resetStory, storyIds } from "../fixtures/story";
import { handlers as agreements } from "./agreements";
import { handlers as logbook } from "./logbook";

const server = setupServer(...agreements, ...logbook);
const base = "http://localhost/api/v1";

async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

const studentAgreement = `/student/agreements/${storyIds.agreement}`;

beforeAll(() => server.listen());
afterAll(() => server.close());
beforeEach(() => resetStory());

describe("mock agreements match the API", () => {
  test("F4.4 the list returns summaries without versions, the active one with weeks", async () => {
    const { body } = await call("GET", "/agreements?as=owner");
    const [draft, active] = body.data;
    expect(draft).not.toHaveProperty("versions");
    expect(draft).toMatchObject({ status: "draft", pendingVersionNo: 2, activeVersionNo: null });
    expect(active).toMatchObject({ status: "active", activeVersionNo: 1, weekCount: 8 });
    expect(active.weekNo).toBeGreaterThan(0);
  });

  test("F4.3 approving an older version answers version_conflict, the latest one activates", async () => {
    await call("POST", `/owner/agreements/${storyIds.agreement}/send`, { version: 2 });
    const stale = await call("POST", `${studentAgreement}/approve`, { version: 1 });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe("version_conflict");
    const approved = await call("POST", `${studentAgreement}/approve`, { version: 2 });
    expect(approved.body.data).toMatchObject({
      status: "active",
      activeVersionNo: 2,
      pendingVersionNo: null,
      firstLogDue: "2026-09-04",
    });
  });

  test("F4.3 a change request needs a note of at least 10 characters", async () => {
    await call("POST", `/owner/agreements/${storyIds.agreement}/send`, { version: 2 });
    const short = await call("POST", `${studentAgreement}/request-change`, {
      version: 2,
      note: "Short",
    });
    expect(short.status).toBe(422);
    expect(short.body.error.fields.note).toBeDefined();
  });
});

describe("mock logbook matches the API", () => {
  test("F4.4 the logbook answers agreement_not_active before both sides approve", async () => {
    const res = await call("GET", `${studentAgreement}/entries`);
    expect(res.status).toBe(422);
    expect(res.body.error).toMatchObject({
      code: "agreement_not_active",
      message: "Agreement not active yet.",
    });
  });

  test("F5.2 a second entry for a week answers entry_exists_for_week with the entry id", async () => {
    await call("POST", `/owner/agreements/${storyIds.agreement}/send`, { version: 2 });
    await call("POST", `${studentAgreement}/approve`, { version: 2 });
    const list = await call("GET", `${studentAgreement}/entries`);
    expect(list.body.data[0]).not.toHaveProperty("versions");
    const res = await call("POST", `${studentAgreement}/entries`, {
      workDate: "2026-09-02",
      minutes: 120,
      role: "investigation",
      description: "Another try at week one",
      submit: true,
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("entry_exists_for_week");
    expect(res.body.error.fields.entryId).toBe(list.body.data.at(-1).id);
  });

  test("F5.6 editing a verified entry creates a pending version 2", async () => {
    await call("POST", `/owner/agreements/${storyIds.agreement}/send`, { version: 2 });
    await call("POST", `${studentAgreement}/approve`, { version: 2 });
    const { body } = await call("GET", `${studentAgreement}/entries`);
    const verified = body.data.find((e: { status: string }) => e.status === "verified");
    const res = await call("PATCH", `/student/entries/${verified.id}`, {
      workDate: verified.current.workDate,
      minutes: 540,
      role: verified.current.role,
      description: verified.current.description,
      submit: true,
    });
    expect(res.body.data).toMatchObject({ status: "pending", current: { versionNo: 2 } });
    expect(res.body.data.versions).toHaveLength(2);
  });
});

test("F5.8 the entry detail returns every version", async () => {
  const res = await call("GET", `/entries/019a0000-0000-7000-8000-00000000e001`);
  expect(res.body.data.versions).toHaveLength(1);
  expect(res.status).toBe(200);
});
