import { z } from "zod";
import { creditRoles, type NeedView } from "@/components/domain/need-card";
import { skillsSchema } from "@/features/onboarding/schema";
import type { Schemas } from "@/lib/api/types";

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const optionalDate = z.string().refine((v) => v === "" || isoDate.test(v), "Enter a valid date.");

export const projectSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(5, "Enter a title between 5 and 140 characters.")
      .max(140, "Enter a title between 5 and 140 characters."),
    abstract: z.string().trim().max(1500, "Use 1,500 characters or fewer."),
    faculty: z.string().trim().max(80, "Use 80 characters or fewer."),
    program: z.string().trim().max(80, "Use 80 characters or fewer."),
    startDate: optionalDate,
    endDate: optionalDate,
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
    path: ["endDate"],
    message: "End date must be on or after the start date.",
  });

export type ProjectValues = z.output<typeof projectSchema>;

export function toProjectInput(values: ProjectValues): Schemas["ProjectInput"] {
  return {
    title: values.title,
    abstract: values.abstract,
    faculty: values.faculty,
    program: values.program,
    startDate: values.startDate || undefined,
    endDate: values.endDate || undefined,
  };
}

function int(min: number, max: number, message: string) {
  return z.number(message).int(message).min(min, message).max(max, message);
}

const creditRoleKeys = creditRoles.map((r) => r.key) as [
  Schemas["CreditRoleKey"],
  ...Schemas["CreditRoleKey"][],
];

const base = {
  title: z
    .string()
    .trim()
    .min(3, "Enter a title between 3 and 100 characters.")
    .max(100, "Enter a title between 3 and 100 characters."),
  description: z.string().trim().max(1000, "Use 1,000 characters or fewer."),
};

export const needSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("assistant"),
    ...base,
    creditRoles: z
      .array(z.enum(creditRoleKeys))
      .min(1, "Choose 1 to 5 different CRediT roles.")
      .max(5, "Choose 1 to 5 different CRediT roles."),
    skills: skillsSchema(1, 10, "Add 1 to 10 skills."),
    hoursPerWeek: int(1, 40, "Enter between 1 and 40 hours."),
    durationWeeks: int(1, 52, "Enter between 1 and 52 weeks."),
    slots: int(1, 20, "Enter between 1 and 20 slots."),
    workMode: z.enum(["onsite", "remote", "both"], "Choose onsite, remote or both."),
    applyBy: z.string().regex(isoDate, "Choose an apply-by date."),
    recognitionAck: z.boolean(),
    recognitionCert: z.boolean(),
    coauthorCondition: z.string().trim().max(200, "Use 200 characters or fewer."),
  }),
  z.object({
    type: z.literal("informant"),
    ...base,
    informantTarget: int(1, 500, "Enter between 1 and 500 informants."),
    sessionMinutes: int(5, 240, "Enter between 5 and 240 minutes."),
    informantMode: z.enum(["online", "onsite", "both"], "Choose online, onsite or both."),
  }),
  z.object({
    type: z.literal("funds"),
    ...base,
    fundsTarget: int(10_000, 1_000_000_000, "Enter between Rp10.000 and Rp1.000.000.000."),
  }),
  z.object({
    type: z.literal("resources"),
    ...base,
    resourceItem: z
      .string()
      .trim()
      .min(1, "Enter the item, up to 100 characters.")
      .max(100, "Enter the item, up to 100 characters."),
    resourceQtyNeeded: int(1, 999, "Enter a quantity between 1 and 999."),
  }),
]);

export type ProjectPeriod = { startDate?: string; endDate?: string };

export function applyByProblem(applyBy: string, period: ProjectPeriod) {
  if (!applyBy) return null;
  if (period.startDate && applyBy < period.startDate)
    return "Choose a date on or after the project start date.";
  if (period.endDate && applyBy > period.endDate)
    return "Choose a date on or before the project end date.";
  return null;
}

export function needSchemaFor(period: ProjectPeriod) {
  return needSchema.superRefine((need, ctx) => {
    if (need.type !== "assistant") return;
    const problem = applyByProblem(need.applyBy, period);
    if (problem) ctx.addIssue({ code: "custom", path: ["applyBy"], message: problem });
  });
}

export type NeedFormValues = {
  type: Schemas["NeedType"];
  title: string;
  description: string;
  creditRoles: Schemas["CreditRoleKey"][];
  skills: string[];
  hoursPerWeek: number;
  durationWeeks: number;
  slots: number;
  workMode: Schemas["WorkMode"];
  applyBy: string;
  recognitionAck: boolean;
  recognitionCert: boolean;
  coauthorCondition: string;
  informantTarget: number;
  sessionMinutes: number;
  informantMode: "online" | "onsite" | "both";
  fundsTarget?: number;
  resourceItem: string;
  resourceQtyNeeded: number;
};

export const emptyNeed: NeedFormValues = {
  type: "assistant",
  title: "",
  description: "",
  creditRoles: [],
  skills: [],
  hoursPerWeek: 6,
  durationWeeks: 8,
  slots: 1,
  workMode: "both",
  applyBy: "",
  recognitionAck: true,
  recognitionCert: false,
  coauthorCondition: "",
  informantTarget: 20,
  sessionMinutes: 45,
  informantMode: "both",
  fundsTarget: undefined,
  resourceItem: "",
  resourceQtyNeeded: 1,
};

export function fromNeed(need: Schemas["Need"]): NeedFormValues {
  return {
    ...emptyNeed,
    type: need.type,
    title: need.title,
    description: need.description ?? "",
    creditRoles: need.creditRoles ?? [],
    skills: need.skills ?? [],
    hoursPerWeek: need.hoursPerWeek ?? emptyNeed.hoursPerWeek,
    durationWeeks: need.durationWeeks ?? emptyNeed.durationWeeks,
    slots: need.slots ?? emptyNeed.slots,
    workMode: need.workMode ?? emptyNeed.workMode,
    applyBy: need.applyBy ?? "",
    recognitionAck: need.recognition?.acknowledgement ?? false,
    recognitionCert: need.recognition?.certificate ?? false,
    coauthorCondition: need.recognition?.coauthorCondition ?? "",
    informantTarget: need.informantTarget ?? emptyNeed.informantTarget,
    sessionMinutes: need.sessionMinutes ?? emptyNeed.sessionMinutes,
    informantMode: need.informantMode ?? emptyNeed.informantMode,
    fundsTarget: need.fundsTarget,
    resourceItem: need.resourceItem ?? "",
    resourceQtyNeeded: need.resourceQtyNeeded ?? emptyNeed.resourceQtyNeeded,
  };
}

const finite = (n: number | undefined) => (n !== undefined && Number.isFinite(n) ? n : undefined);

export function toNeedInput(v: NeedFormValues): Schemas["NeedInput"] {
  const common = {
    type: v.type,
    title: v.title.trim(),
    description: v.description.trim(),
    source: "form" as const,
  };
  switch (v.type) {
    case "assistant":
      return {
        ...common,
        creditRoles: v.creditRoles,
        skills: v.skills,
        hoursPerWeek: finite(v.hoursPerWeek),
        durationWeeks: finite(v.durationWeeks),
        slots: finite(v.slots),
        workMode: v.workMode,
        applyBy: v.applyBy || undefined,
        recognition: {
          acknowledgement: v.recognitionAck,
          certificate: v.recognitionCert,
          coauthorCondition: v.coauthorCondition.trim() || undefined,
        },
      };
    case "informant":
      return {
        ...common,
        informantTarget: finite(v.informantTarget),
        sessionMinutes: finite(v.sessionMinutes),
        informantMode: v.informantMode,
      };
    case "funds":
      return { ...common, fundsTarget: finite(v.fundsTarget) };
    case "resources":
      return {
        ...common,
        resourceItem: v.resourceItem.trim(),
        resourceQtyNeeded: finite(v.resourceQtyNeeded),
      };
  }
}

export function previewNeed(v: NeedFormValues, placeholder = "Role title"): NeedView {
  return { ...toNeedInput(v), title: v.title.trim() || placeholder, filledSlots: 0 };
}
