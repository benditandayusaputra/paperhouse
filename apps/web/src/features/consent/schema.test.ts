import { describe, expect, test } from "vitest";
import { translate } from "@/i18n/translate";
import { sessionTime } from "./format";
import {
  emptySession,
  isoToWibInput,
  sessionSchema,
  sessionValues,
  toSessionInput,
  wibInputToIso,
  type InformantSession,
  type SessionValues,
} from "./schema";

const valid: SessionValues = {
  ...emptySession("need-1"),
  topic: "Commute routes and transfers",
  place: "Room 3.12, Faculty of Computing",
  startsAt: "2026-12-20T10:00",
  endsAt: "2026-12-20T10:45",
  consent: {
    version: "v1.2",
    why: "We want to understand how students get to campus.",
    whatWeRecord: "Your answers, as written notes.",
    retention: "Until 31 Mar 2027, then deleted.",
    rights: "Skip any question. Withdraw at any time.",
    retainUntil: "2027-03-31",
  },
};

function issues(values: unknown) {
  const result = sessionSchema.safeParse(values);
  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((i) => [i.path.join("."), i.message]));
}

describe("F8.1 session form", () => {
  test("accepts a complete onsite session", () => {
    expect(issues(valid)).toEqual({});
  });

  test("requires a place onsite and an https link online", () => {
    expect(issues({ ...valid, place: "" })).toEqual({
      place: "Enter where the session takes place.",
    });
    expect(issues({ ...valid, mode: "online", onlineLink: "http://meet.example" })).toEqual({
      onlineLink: "Enter a meeting link that starts with https://.",
    });
    expect(
      issues({ ...valid, mode: "online", place: "", onlineLink: "https://meet.example" }),
    ).toEqual({});
  });

  test("rejects an end before the start, slots outside 1 to 50 and empty consent text", () => {
    expect(
      issues({
        ...valid,
        endsAt: "2026-12-20T09:00",
        slots: 51,
        consent: { ...valid.consent, rights: " " },
      }),
    ).toEqual({
      endsAt: "The session must end after it starts.",
      slots: "Choose 1 to 50 slots.",
      "consent.rights": "Write 1 to 1,000 characters.",
    });
  });

  test("sends WIB times as UTC instants and drops the link onsite", () => {
    const input = toSessionInput({ ...valid, onlineLink: "https://old.example" }, "open");
    expect(input.startsAt).toBe("2026-12-20T03:00:00.000Z");
    expect(input.endsAt).toBe("2026-12-20T03:45:00.000Z");
    expect(input.isOnline).toBe(false);
    expect(input.onlineLink).toBeUndefined();
    expect(input.status).toBe("open");
  });

  test("round trips a saved session into form values", () => {
    const saved = {
      ...toSessionInput(valid),
      id: "s1",
      slug: "commute-routes-abc123",
      status: "draft",
      consentedCount: 0,
    } as InformantSession;
    expect(sessionValues(saved)).toEqual(valid);
    expect(isoToWibInput(wibInputToIso("2026-12-31T23:30"))).toBe("2026-12-31T23:30");
  });
});

describe("F8.3 session time", () => {
  test("shows the WIB date and time range", () => {
    const t = (key: string, vars?: Record<string, string | number>) => translate("en", key, vars);
    expect(sessionTime(t, "2026-12-20T03:00:00Z", "2026-12-20T03:45:00Z")).toBe(
      "20 Dec 2026, 10:00 to 10:45 WIB",
    );
  });
});
