import { describe, expect, test } from "vitest";
import {
  agreementDraftSchema,
  changeRequestSchema,
  toDraftInput,
  weekCount,
  type AgreementDraftValues,
} from "../agreements/schema";
import { entrySchema, returnNoteSchema, toEntryInput, todayInJakarta } from "./schema";

const draft: AgreementDraftValues = {
  roles: [
    { role: "investigation", degree: "lead" },
    { role: "data_curation", degree: "equal" },
  ],
  hoursPerWeek: 6,
  startDate: "2026-09-01",
  endDate: "2026-10-26",
  acknowledgement: true,
  coauthor: true,
  coauthorCondition: "if the data chapter is published",
  certificate: false,
};

function firstError(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.success ? undefined : result.error?.issues[0].message;
}

describe("agreementDraftSchema", () => {
  test("F4.1 accepts a valid draft", () => {
    expect(agreementDraftSchema.safeParse(draft).success).toBe(true);
  });

  test("F4.1 needs 1 to 5 unique roles", () => {
    expect(firstError(agreementDraftSchema.safeParse({ ...draft, roles: [] }))).toBe(
      "Add at least one role",
    );
    const duplicate = [draft.roles[0], { role: "investigation", degree: "equal" }];
    expect(firstError(agreementDraftSchema.safeParse({ ...draft, roles: duplicate }))).toBe(
      "Each role can appear once",
    );
    const six = (
      [
        "conceptualization",
        "investigation",
        "methodology",
        "software",
        "validation",
        "visualization",
      ] as const
    ).map((role) => ({ role, degree: "supporting" as const }));
    expect(agreementDraftSchema.safeParse({ ...draft, roles: six }).success).toBe(false);
  });

  test.each([0, 41, 6.5])("F4.1 rejects %s hours per week", (hoursPerWeek) => {
    expect(firstError(agreementDraftSchema.safeParse({ ...draft, hoursPerWeek }))).toBe(
      "Enter between 1 and 40 hours",
    );
  });

  test("F4.1 needs the end on or after the start and at most 52 weeks", () => {
    expect(firstError(agreementDraftSchema.safeParse({ ...draft, endDate: "2026-08-01" }))).toBe(
      "End date must be on or after the start date",
    );
    expect(firstError(agreementDraftSchema.safeParse({ ...draft, endDate: "2027-12-01" }))).toBe(
      "Keep the period within 52 weeks",
    );
  });

  test("F4.1 the seed period is 8 weeks like the API counts it and maps recognition", () => {
    expect(weekCount("2026-09-01", "2026-10-26")).toBe(8);
    expect(weekCount("2026-09-01", "2026-10-27")).toBe(9);
    expect(weekCount("2026-09-01", "2026-09-01")).toBe(1);
    expect(toDraftInput(draft).recognition).toEqual({
      acknowledgement: true,
      coauthorCondition: "if the data chapter is published",
      certificate: false,
    });
    expect(
      toDraftInput({ ...draft, coauthor: false }).recognition.coauthorCondition,
    ).toBeUndefined();
  });
});

describe("changeRequestSchema", () => {
  test("F4.3 the note is 10 to 500 characters", () => {
    expect(changeRequestSchema.safeParse({ note: "Too short" }).success).toBe(false);
    expect(
      changeRequestSchema.safeParse({ note: "Lowered so it fits around midterms." }).success,
    ).toBe(true);
    expect(changeRequestSchema.safeParse({ note: "x".repeat(501) }).success).toBe(false);
  });
});

describe("entrySchema", () => {
  const valid = {
    workDate: "2026-10-08",
    hours: 6,
    role: "visualization",
    description: "Drew route maps for 3 commuting corridors",
  };

  test("F5.1 accepts a valid entry and converts hours to minutes", () => {
    const parsed = entrySchema.parse(valid);
    expect(toEntryInput(parsed, true)).toEqual({
      workDate: "2026-10-08",
      minutes: 360,
      role: "visualization",
      description: "Drew route maps for 3 commuting corridors",
      submit: true,
    });
  });

  test.each([0, 0.25, 40.5, 5.3])("F5.1 rejects %s hours", (hours) => {
    expect(entrySchema.safeParse({ ...valid, hours }).success).toBe(false);
  });

  test("F5.1 needs a role and a 10 to 600 character description", () => {
    expect(firstError(entrySchema.safeParse({ ...valid, role: "" }))).toBe(
      "Choose a role from your agreement",
    );
    expect(entrySchema.safeParse({ ...valid, description: "short" }).success).toBe(false);
    expect(entrySchema.safeParse({ ...valid, description: "x".repeat(601) }).success).toBe(false);
  });

  test("F5.2 the work date cannot be in the future (WIB)", () => {
    expect(firstError(entrySchema.safeParse({ ...valid, workDate: "2999-01-01" }))).toBe(
      "The date cannot be in the future",
    );
    expect(todayInJakarta(new Date("2026-10-08T18:00:00Z"))).toBe("2026-10-09");
  });
});

describe("returnNoteSchema", () => {
  test("F5.4 returning needs a note of 3 to 500 characters naming the student", () => {
    const schema = returnNoteSchema("Bima");
    expect(firstError(schema.safeParse("  "))).toBe("Add a note so Bima knows what to fix.");
    expect(schema.safeParse("Please attach the cleaned CSV.").success).toBe(true);
    expect(schema.safeParse("x".repeat(501)).success).toBe(false);
  });
});
