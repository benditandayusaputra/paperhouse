import { z } from "zod";
import { creditRoleKeys, degreeKeys } from "@/components/domain/credit";
import type { Schemas } from "@/lib/api/types";

const day = 86_400_000;
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");

export const agreementDraftSchema = z
  .object({
    roles: z
      .array(z.object({ role: z.enum(creditRoleKeys), degree: z.enum(degreeKeys) }))
      .min(1, "Add at least one role")
      .max(5, "Add at most 5 roles")
      .refine((roles) => new Set(roles.map((r) => r.role)).size === roles.length, {
        message: "Each role can appear once",
      }),
    hoursPerWeek: z
      .number({ error: "Enter between 1 and 40 hours" })
      .int("Enter between 1 and 40 hours")
      .min(1, "Enter between 1 and 40 hours")
      .max(40, "Enter between 1 and 40 hours"),
    startDate: isoDate,
    endDate: isoDate,
    acknowledgement: z.boolean(),
    coauthor: z.boolean(),
    coauthorCondition: z.string().max(200),
    certificate: z.boolean(),
  })
  .refine((v) => v.startDate <= v.endDate, {
    path: ["endDate"],
    message: "End date must be on or after the start date",
  })
  .refine((v) => Date.parse(v.endDate) - Date.parse(v.startDate) <= 364 * day, {
    path: ["endDate"],
    message: "Keep the period within 52 weeks",
  });

export type AgreementDraftValues = z.infer<typeof agreementDraftSchema>;

export function toDraftValues(version: Schemas["AgreementVersion"]): AgreementDraftValues {
  return {
    roles: version.roles.map(({ role, degree }) => ({ role, degree })),
    hoursPerWeek: version.hoursPerWeek,
    startDate: version.startDate,
    endDate: version.endDate,
    acknowledgement: version.recognition.acknowledgement,
    coauthor: Boolean(version.recognition.coauthorCondition),
    coauthorCondition: version.recognition.coauthorCondition || "if the data chapter is published",
    certificate: version.recognition.certificate,
  };
}

export function toDraftInput(values: AgreementDraftValues): Schemas["AgreementDraftInput"] {
  return {
    roles: values.roles,
    hoursPerWeek: values.hoursPerWeek,
    startDate: values.startDate,
    endDate: values.endDate,
    recognition: {
      acknowledgement: values.acknowledgement,
      coauthorCondition: values.coauthor ? values.coauthorCondition : undefined,
      certificate: values.certificate,
    },
  };
}

export function weekCount(startDate: string, endDate: string) {
  const days = (Date.parse(endDate) - Date.parse(startDate)) / day;
  return Number.isFinite(days) && days >= 0 ? Math.ceil((days + 1) / 7) : 0;
}

export const changeRequestSchema = z.object({
  note: z
    .string()
    .trim()
    .min(10, "Write at least 10 characters so the owner knows what to change")
    .max(500, "Keep the note under 500 characters"),
});

export type ChangeRequestValues = z.infer<typeof changeRequestSchema>;
