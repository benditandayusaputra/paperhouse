import { z } from "zod";
import type { Schemas } from "@/lib/api/types";

export function skillsSchema(min: number, max: number, countMessage: string) {
  return z
    .array(z.string())
    .min(min, countMessage)
    .max(max, countMessage)
    .refine(
      (skills) => skills.every((s) => s.length >= 2 && s.length <= 40),
      "Each skill needs 2 to 40 characters.",
    );
}

export const onboardingSchema = z.object({
  role: z.enum(["student", "owner", "both"], "Choose student, project owner or both."),
  name: z
    .string()
    .trim()
    .min(2, "Enter a name between 2 and 80 characters.")
    .max(80, "Enter a name between 2 and 80 characters."),
  title: z.string().trim().max(80, "Use 80 characters or fewer."),
  program: z.string().trim().max(80, "Use 80 characters or fewer."),
  semester: z.string().refine((value) => {
    if (value === "") return true;
    const n = Number(value);
    return Number.isInteger(n) && n >= 1 && n <= 14;
  }, "Choose a semester between 1 and 14."),
  bio: z.string().trim().max(280, "Use 280 characters or fewer."),
  skills: skillsSchema(0, 12, "Add up to 12 skills."),
  signingAcknowledged: z
    .boolean()
    .refine((value) => value, "Confirm that you understand how signing works."),
});

export type OnboardingValues = z.output<typeof onboardingSchema>;

export const stepFields = {
  1: ["role"],
  2: ["name", "title", "program", "semester", "bio", "skills"],
  3: ["signingAcknowledged"],
} as const satisfies Record<number, readonly (keyof OnboardingValues)[]>;

export function stepOf(field: string): 1 | 2 | 3 {
  if (field === "role") return 1;
  if (field === "signingAcknowledged") return 3;
  return 2;
}

export function toOnboardingInput(values: OnboardingValues): Schemas["OnboardingInput"] {
  const isStudent = values.role !== "owner";
  return {
    role: values.role,
    profile: {
      name: values.name,
      title: values.role === "student" ? undefined : values.title || undefined,
      program: isStudent ? values.program || undefined : undefined,
      semester: isStudent && values.semester ? Number(values.semester) : undefined,
      bio: values.bio || undefined,
      skills: isStudent ? values.skills : [],
    },
    privacy: { portfolioMode: "share" },
    signingAcknowledged: true,
  };
}

export function homeFor(me: Pick<Schemas["Me"], "lastView" | "capabilities">) {
  if (!me.capabilities.student && !me.capabilities.owner && me.capabilities.admin)
    return "/admin/domains";
  return me.lastView === "owner" ? "/owner" : "/student";
}
