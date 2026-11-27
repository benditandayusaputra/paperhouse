import { describe, expect, test } from "vitest";
import { applySchema, cvProblem, daysLabel, toApplicationInput, type ApplyValues } from "./schema";

const valid: ApplyValues = {
  motivation: "I ran two campus surveys and cleaned the results in Python.",
  hoursPerWeek: 6,
  availableFrom: "2026-12-01",
  preferredDays: ["weekdays", "saturday"],
  cvFileId: "",
  shareProfile: true,
};

function issues(values: unknown) {
  const result = applySchema.safeParse(values);
  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((i) => [i.path.join("."), i.message]));
}

describe("apply schema", () => {
  test("F3.3 accepts a complete application", () => {
    expect(issues(valid)).toEqual({});
  });

  test("F3.3 motivation needs 30 to 500 characters", () => {
    expect(issues({ ...valid, motivation: "Too short" })).toEqual({
      motivation: "Write 30 to 500 characters.",
    });
    expect(issues({ ...valid, motivation: "x".repeat(501) })).toEqual({
      motivation: "Write 30 to 500 characters.",
    });
  });

  test("F3.3 hours must be between 1 and 40", () => {
    expect(issues({ ...valid, hoursPerWeek: 0 })).toEqual({
      hoursPerWeek: "Enter between 1 and 40 hours.",
    });
    expect(issues({ ...valid, hoursPerWeek: 41 })).toEqual({
      hoursPerWeek: "Enter between 1 and 40 hours.",
    });
  });

  test("F3.3 needs a start date, a preferred day and consent", () => {
    expect(issues({ ...valid, availableFrom: "", preferredDays: [], shareProfile: false })).toEqual(
      {
        availableFrom: "Choose the date you can start.",
        preferredDays: "Choose weekdays, Saturday or Sunday.",
        shareProfile: "Agree to share your profile with the owner.",
      },
    );
  });

  test("F3.3 only a PDF up to 5 MB is a valid CV", () => {
    const pdf = (size: number) =>
      new File([new Uint8Array(size)], "cv.pdf", { type: "application/pdf" });
    expect(cvProblem(pdf(1024))).toBeNull();
    expect(cvProblem(pdf(5 * 1024 * 1024 + 1))).toBe("Choose a PDF up to 5 MB.");
    expect(cvProblem(new File(["x"], "cv.png", { type: "image/png" }))).toBe("Choose a PDF file.");
  });

  test("F3.3 maps the form to the API input and leaves out an empty CV", () => {
    expect(toApplicationInput(valid)).toEqual({
      motivation: valid.motivation,
      hoursPerWeek: 6,
      availableFrom: "2026-12-01",
      preferredDays: ["weekdays", "saturday"],
      cvFileId: undefined,
      shareProfile: true,
    });
  });

  test("F3.6 lists preferred days in words", () => {
    expect(daysLabel(["weekdays", "saturday"])).toBe("Weekdays and Saturday");
    expect(daysLabel(["weekdays", "saturday", "sunday"])).toBe("Weekdays, Saturday and Sunday");
  });
});
