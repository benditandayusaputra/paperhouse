import { z } from "zod";
import type { Schemas } from "@/lib/api/types";

export type FundingGoal = Schemas["FundingGoal"];
export type Pledge = Schemas["Pledge"];
export type SupporterType = Schemas["PledgeInput"]["supporterType"];

export const pledgePresets = [100_000, 250_000, 500_000];

export const supporterTypes: { value: SupporterType; label: string }[] = [
  { value: "alumni", label: "Alumni" },
  { value: "lab", label: "Lab" },
  { value: "small_sponsor", label: "Small sponsor" },
  { value: "other", label: "Other" },
];

export function supporterLabel(type: string) {
  return supporterTypes.find((s) => s.value === type)?.label ?? "Other";
}

export function barPercent(percent: number) {
  return Math.max(0, Math.min(100, percent));
}

export function rupiahDigits(text: string) {
  const digits = text.replace(/\D/g, "");
  return digits ? Number(digits) : Number.NaN;
}

export function acceptsPledges(goal: Pick<FundingGoal, "status" | "openUntil">, today: string) {
  return goal.status === "open" && goal.openUntil >= today;
}

export function fieldErrors(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "");
    out[key] ??= issue.message;
  }
  return out;
}

const titleMessage = "Enter a title between 3 and 120 characters.";
const targetMessage = "Choose a target between Rp10.000 and Rp1.000.000.000.";
const amountMessage = "Choose an amount between Rp10.000 and Rp100.000.000.";

export const goalSchema = z.object({
  title: z.string().trim().min(3, titleMessage).max(120, titleMessage),
  purpose: z.string().trim().max(300, "Use 300 characters or fewer."),
  targetAmount: z
    .number(targetMessage)
    .int(targetMessage)
    .min(10_000, targetMessage)
    .max(1_000_000_000, targetMessage),
  openUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose today or a later date."),
});

export const pledgeSchema = z
  .object({
    amount: z
      .number(amountMessage)
      .int(amountMessage)
      .min(10_000, amountMessage)
      .max(100_000_000, amountMessage),
    anonymous: z.boolean(),
    displayName: z.string().trim().max(80, "Use 80 characters or fewer."),
    supporterType: z.enum(["alumni", "lab", "small_sponsor", "other"], {
      error: "Choose who you are pledging as.",
    }),
    message: z.string().trim().max(200, "Use 200 characters or fewer."),
    acknowledgeSimulation: z.literal(true, { error: "Confirm that this pledge is a simulation." }),
  })
  .refine((v) => v.anonymous || v.displayName.length > 0, {
    path: ["displayName"],
    message: "Enter a name or pledge anonymously.",
  })
  .transform((v) => ({ ...v, displayName: v.anonymous ? "" : v.displayName }));
