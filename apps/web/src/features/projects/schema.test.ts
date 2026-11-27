import { describe, expect, test } from "vitest";
import { emptyNeed, needSchema, projectSchema, toNeedInput, type NeedFormValues } from "./schema";

function issues(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  return result.success
    ? {}
    : Object.fromEntries(result.error!.issues.map((i) => [i.path.join("."), i.message]));
}

const project = {
  title: "Campus bike parking",
  abstract: "",
  faculty: "",
  program: "",
  startDate: "",
  endDate: "",
};

const assistant: NeedFormValues = {
  ...emptyNeed,
  title: "Research assistant",
  creditRoles: ["investigation"],
  skills: ["Survey design"],
  applyBy: "2026-12-30",
};

describe("project schema", () => {
  test("F2.1 title is 5 to 140 characters and abstract up to 1,500", () => {
    expect(issues(projectSchema.safeParse(project))).toEqual({});
    expect(issues(projectSchema.safeParse({ ...project, title: "Bike" })).title).toBe(
      "Enter a title between 5 and 140 characters.",
    );
    expect(
      issues(projectSchema.safeParse({ ...project, title: "x".repeat(141) })).title,
    ).toBeDefined();
    expect(
      issues(projectSchema.safeParse({ ...project, abstract: "a".repeat(1501) })).abstract,
    ).toBe("Use 1,500 characters or fewer.");
  });

  test("F2.1 end date cannot be before the start date", () => {
    expect(
      issues(
        projectSchema.safeParse({ ...project, startDate: "2026-09-02", endDate: "2026-09-01" }),
      ).endDate,
    ).toBe("End date must be on or after the start date.");
  });
});

describe("need schema", () => {
  test("F2.2 accepts a complete assistant need", () => {
    expect(issues(needSchema.safeParse(assistant))).toEqual({});
  });

  test("F2.2 need title is 3 to 100 characters as in the contract", () => {
    expect(issues(needSchema.safeParse({ ...assistant, title: "RA" })).title).toBe(
      "Enter a title between 3 and 100 characters.",
    );
    expect(issues(needSchema.safeParse({ ...assistant, title: "RAs" }))).toEqual({});
    expect(
      issues(needSchema.safeParse({ ...assistant, title: "x".repeat(101) })).title,
    ).toBeDefined();
  });

  test("F2.2 assistant limits match SPEC Appendix D", () => {
    const check = (values: Partial<NeedFormValues>) =>
      issues(needSchema.safeParse({ ...assistant, ...values }));
    expect(check({ creditRoles: [] }).creditRoles).toBe("Choose 1 to 5 different CRediT roles.");
    expect(
      check({
        creditRoles: [
          "investigation",
          "software",
          "validation",
          "methodology",
          "resources",
          "supervision",
        ],
      }).creditRoles,
    ).toBeDefined();
    expect(check({ skills: [] }).skills).toBe("Add 1 to 10 skills.");
    expect(
      check({ skills: Array.from({ length: 11 }, (_, i) => `Skill ${i}`) }).skills,
    ).toBeDefined();
    expect(check({ hoursPerWeek: 41 }).hoursPerWeek).toBe("Enter between 1 and 40 hours.");
    expect(check({ hoursPerWeek: Number.NaN }).hoursPerWeek).toBe("Enter between 1 and 40 hours.");
    expect(check({ durationWeeks: 53 }).durationWeeks).toBe("Enter between 1 and 52 weeks.");
    expect(check({ slots: 21 }).slots).toBe("Enter between 1 and 20 slots.");
    expect(check({ applyBy: "" }).applyBy).toBe("Choose an apply-by date.");
  });

  test("F2.2 other types only check their own fields", () => {
    const base = { ...emptyNeed, title: "Who we need" };
    expect(
      issues(needSchema.safeParse({ ...base, type: "informant", informantTarget: 501 }))
        .informantTarget,
    ).toBe("Enter between 1 and 500 informants.");
    expect(
      issues(needSchema.safeParse({ ...base, type: "funds", fundsTarget: 9_999 })).fundsTarget,
    ).toBe("Enter between Rp10.000 and Rp1.000.000.000.");
    expect(issues(needSchema.safeParse({ ...base, type: "funds", fundsTarget: 10_000 }))).toEqual(
      {},
    );
    expect(
      issues(needSchema.safeParse({ ...base, type: "resources", resourceItem: "" })).resourceItem,
    ).toBe("Enter the item, up to 100 characters.");
  });

  test("F2.2 builds a NeedInput with only the fields of its type", () => {
    expect(toNeedInput(assistant)).toEqual({
      type: "assistant",
      title: "Research assistant",
      description: "",
      source: "form",
      creditRoles: ["investigation"],
      skills: ["Survey design"],
      hoursPerWeek: 6,
      durationWeeks: 8,
      slots: 1,
      workMode: "both",
      applyBy: "2026-12-30",
      recognition: { acknowledgement: true, certificate: false, coauthorCondition: undefined },
    });
    expect(
      toNeedInput({ ...emptyNeed, type: "funds", title: "Vouchers", fundsTarget: 4_500_000 }),
    ).toEqual({
      type: "funds",
      title: "Vouchers",
      description: "",
      source: "form",
      fundsTarget: 4_500_000,
    });
  });
});
