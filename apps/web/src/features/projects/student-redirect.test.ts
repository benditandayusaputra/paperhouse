import { describe, expect, test } from "vitest";
import type { Me } from "@/lib/api/types";
import { isStudentView, signedInProjectHref } from "./student-redirect";

const me = (student: boolean, lastView: "student" | "owner") =>
  ({ capabilities: { student, owner: !student, admin: false }, lastView }) as Me;

describe("student redirect", () => {
  test("F3 a signed-in student viewing as student goes to the student project page", () => {
    expect(isStudentView(me(true, "student"))).toBe(true);
    expect(isStudentView(me(true, "owner"))).toBe(false);
    expect(isStudentView(me(false, "owner"))).toBe(false);
    expect(isStudentView(undefined)).toBe(false);
  });
});

describe("signed-in project page", () => {
  const viewer = { slug: "s", projectId: "p1", ownerId: "o1" };
  const as = (id: string, student: boolean, lastView: "student" | "owner") =>
    ({ ...me(student, lastView), id }) as Me;

  test("the owner goes to the owner project page, even when viewing as a student", () => {
    expect(signedInProjectHref(as("o1", true, "student"), viewer)).toBe("/owner/projects/p1");
  });

  test("a student goes to the student page and other owners stay on the public page", () => {
    expect(signedInProjectHref(as("x", true, "student"), viewer)).toBe("/student/projects/s");
    expect(signedInProjectHref(as("x", false, "owner"), viewer)).toBeNull();
    expect(signedInProjectHref(undefined, viewer)).toBeNull();
  });
});
