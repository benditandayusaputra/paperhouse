import { describe, expect, test } from "vitest";
import { homeFor, onboardingSchema, toOnboardingInput, type OnboardingValues } from "./schema";

const valid: OnboardingValues = {
  role: "student",
  name: "Nadia Putri",
  title: "",
  program: "Information Systems",
  semester: "5",
  bio: "",
  skills: ["Python"],
  signingAcknowledged: true,
};

function errorsOf(values: Partial<OnboardingValues>) {
  const result = onboardingSchema.safeParse({ ...valid, ...values });
  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((i) => [i.path.join("."), i.message]));
}

describe("onboarding schema", () => {
  test("F1.4 accepts a complete student profile", () => {
    expect(errorsOf({})).toEqual({});
  });

  test("F1.4 requires the signing acknowledgement to finish", () => {
    expect(errorsOf({ signingAcknowledged: false })).toEqual({
      signingAcknowledged: "Confirm that you understand how signing works.",
    });
  });

  test("F1.4 limits match SPEC Appendix D and 8.1", () => {
    expect(errorsOf({ name: "N" }).name).toBe("Enter a name between 2 and 80 characters.");
    expect(errorsOf({ name: "N".repeat(81) }).name).toBeDefined();
    expect(errorsOf({ bio: "b".repeat(280) })).toEqual({});
    expect(errorsOf({ bio: "b".repeat(281) }).bio).toBe("Use 280 characters or fewer.");
    expect(errorsOf({ semester: "15" }).semester).toBe("Choose a semester between 1 and 14.");
    expect(errorsOf({ skills: Array.from({ length: 12 }, (_, i) => `Skill ${i}`) })).toEqual({});
    expect(errorsOf({ skills: Array.from({ length: 13 }, (_, i) => `Skill ${i}`) }).skills).toBe(
      "Add up to 12 skills.",
    );
    expect(errorsOf({ skills: ["x"] }).skills).toBe("Each skill needs 2 to 40 characters.");
  });

  test("F1.4 builds the API body and drops student fields for owners", () => {
    expect(toOnboardingInput(valid)).toEqual({
      role: "student",
      profile: {
        name: "Nadia Putri",
        program: "Information Systems",
        semester: 5,
        skills: ["Python"],
      },
      privacy: { portfolioMode: "share" },
      signingAcknowledged: true,
    });
    const owner = toOnboardingInput({
      ...valid,
      role: "owner",
      title: "Lecturer in Information Systems",
    });
    expect(owner.profile).toEqual({
      name: "Nadia Putri",
      title: "Lecturer in Information Systems",
      skills: [],
    });
  });

  test("F1.4 lands on the home of the last view", () => {
    const caps = { student: true, owner: true, admin: false };
    expect(homeFor({ lastView: "owner", capabilities: caps })).toBe("/owner");
    expect(homeFor({ lastView: "student", capabilities: caps })).toBe("/student");
    expect(
      homeFor({ lastView: "owner", capabilities: { student: false, owner: false, admin: true } }),
    ).toBe("/admin/domains");
  });
});
