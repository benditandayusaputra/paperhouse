import { describe, expect, test } from "vitest";
import type { Me } from "@/lib/api/types";
import { isStudentView } from "./student-redirect";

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
