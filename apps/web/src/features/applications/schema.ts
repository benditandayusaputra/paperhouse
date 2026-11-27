import { z } from "zod";
import type { T } from "@/i18n/i18n";
import { translate } from "@/i18n/translate";
import type { Schemas } from "@/lib/api/types";

export const preferredDays = [
  { value: "weekdays", label: "Weekdays" },
  { value: "saturday", label: "Saturday" },
  { value: "sunday", label: "Sunday" },
] as const;

export type PreferredDay = (typeof preferredDays)[number]["value"];

export const cvMaxBytes = 5 * 1024 * 1024;

export const applySchema = z.object({
  motivation: z
    .string()
    .trim()
    .min(30, "Write 30 to 500 characters.")
    .max(500, "Write 30 to 500 characters."),
  hoursPerWeek: z
    .number("Enter between 1 and 40 hours.")
    .int("Enter between 1 and 40 hours.")
    .min(1, "Enter between 1 and 40 hours.")
    .max(40, "Enter between 1 and 40 hours."),
  availableFrom: z.iso.date("Choose the date you can start."),
  preferredDays: z
    .array(z.enum(["weekdays", "saturday", "sunday"]))
    .min(1, "Choose weekdays, Saturday or Sunday."),
  cvFileId: z.string(),
  shareProfile: z.boolean().refine((v) => v, "Agree to share your profile with the owner."),
});

export type ApplyValues = z.output<typeof applySchema>;

export function cvProblem(file: File) {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) return "Choose a PDF file.";
  if (file.size > cvMaxBytes) return "Choose a PDF up to 5 MB.";
  return null;
}

export function toApplicationInput(values: ApplyValues): Schemas["ApplicationInput"] {
  return {
    motivation: values.motivation,
    hoursPerWeek: values.hoursPerWeek,
    availableFrom: values.availableFrom,
    preferredDays: values.preferredDays,
    cvFileId: values.cvFileId || undefined,
    shareProfile: true,
  };
}

const english: T = (key, vars) => translate("en", key, vars);

export function daysLabel(days: string[], t: T = english) {
  const labels = preferredDays.filter((d) => days.includes(d.value)).map((d) => t(d.label));
  if (labels.length <= 1) return labels[0] ?? "";
  return t("{list} and {last}", { list: labels.slice(0, -1).join(", "), last: labels.at(-1)! });
}
