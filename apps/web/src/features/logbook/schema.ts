import { z } from "zod";
import { creditRoleKeys } from "@/components/domain/credit";
import type { T } from "@/i18n/i18n";
import { translate } from "@/i18n/translate";
import type { Schemas } from "@/lib/api/types";

const hoursMessage = "Enter between 0.5 and 40 hours";

export function todayInJakarta(now = new Date()) {
  return new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

export const entrySchema = z.object({
  workDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date you worked")
    .refine((date) => date <= todayInJakarta(), "The date cannot be in the future"),
  hours: z
    .number({ error: hoursMessage })
    .min(0.5, hoursMessage)
    .max(40, hoursMessage)
    .refine((hours) => Number.isInteger(hours * 2), "Use steps of 0.5 hours"),
  role: z.enum(creditRoleKeys, { error: "Choose a role from your agreement" }),
  description: z
    .string()
    .trim()
    .min(10, "Describe your work in at least 10 characters")
    .max(600, "Keep the description under 600 characters"),
});

export type EntryValues = z.infer<typeof entrySchema>;

export function toEntryInput(values: EntryValues, submit: boolean): Schemas["EntryInput"] {
  return {
    workDate: values.workDate,
    minutes: Math.round(values.hours * 60),
    role: values.role,
    description: values.description,
    submit,
  };
}

export function returnNoteSchema(
  studentFirstName: string,
  t: T = (key, vars) => translate("en", key, vars),
) {
  return z
    .string()
    .trim()
    .min(3, t("Add a note so {name} knows what to fix.", { name: studentFirstName }))
    .max(500, t("Keep the note under 500 characters."));
}
