import { z } from "zod";
import type { Schemas } from "@/lib/api/types";

export type InformantSession = Schemas["InformantSession"];
export type SessionInput = Schemas["InformantSessionInput"] & {
  status?: InformantSession["status"];
};

const wibOffsetMs = 7 * 60 * 60 * 1000;
const localDateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const isoDate = /^\d{4}-\d{2}-\d{2}$/;

export function wibInputToIso(local: string) {
  return new Date(`${local}:00+07:00`).toISOString();
}

export function isoToWibInput(iso: string) {
  return new Date(new Date(iso).getTime() + wibOffsetMs).toISOString().slice(0, 16);
}

const consentText = z
  .string()
  .trim()
  .min(1, "Write 1 to 1,000 characters.")
  .max(1000, "Write 1 to 1,000 characters.");

export const sessionSchema = z
  .object({
    needId: z.string().min(1, "Choose an informant need of this project."),
    topic: z
      .string()
      .trim()
      .min(3, "Enter a topic between 3 and 120 characters.")
      .max(120, "Enter a topic between 3 and 120 characters."),
    mode: z.enum(["onsite", "online"]),
    place: z.string().trim().max(200, "Use 200 characters or fewer."),
    onlineLink: z.string().trim().max(300, "Enter a meeting link that starts with https://."),
    startsAt: z.string().regex(localDateTime, "Choose when the session starts."),
    endsAt: z.string().regex(localDateTime, "Choose when the session ends."),
    slots: z
      .number("Choose 1 to 50 slots.")
      .int("Choose 1 to 50 slots.")
      .min(1, "Choose 1 to 50 slots.")
      .max(50, "Choose 1 to 50 slots."),
    consent: z.object({
      version: z
        .string()
        .trim()
        .min(1, "Enter a version such as v1.2.")
        .max(20, "Enter a version such as v1.2."),
      why: consentText,
      whatWeRecord: consentText,
      retention: consentText,
      rights: consentText,
      retainUntil: z.string().regex(isoDate, "Choose today or a later date."),
    }),
  })
  .superRefine((v, ctx) => {
    if (v.mode === "onsite" && !v.place)
      ctx.addIssue({
        code: "custom",
        path: ["place"],
        message: "Enter where the session takes place.",
      });
    if (v.mode === "online" && !v.onlineLink.startsWith("https://"))
      ctx.addIssue({
        code: "custom",
        path: ["onlineLink"],
        message: "Enter a meeting link that starts with https://.",
      });
    if (v.endsAt <= v.startsAt)
      ctx.addIssue({
        code: "custom",
        path: ["endsAt"],
        message: "The session must end after it starts.",
      });
  });

export type SessionValues = z.output<typeof sessionSchema>;

export function emptySession(needId: string): SessionValues {
  return {
    needId,
    topic: "",
    mode: "onsite",
    place: "",
    onlineLink: "",
    startsAt: "",
    endsAt: "",
    slots: 5,
    consent: {
      version: "v1.0",
      why: "",
      whatWeRecord: "",
      retention: "",
      rights: "",
      retainUntil: "",
    },
  };
}

export function sessionValues(s: InformantSession): SessionValues {
  return {
    needId: s.needId,
    topic: s.topic,
    mode: s.isOnline ? "online" : "onsite",
    place: s.place ?? "",
    onlineLink: s.onlineLink ?? "",
    startsAt: isoToWibInput(s.startsAt),
    endsAt: isoToWibInput(s.endsAt),
    slots: s.slots,
    consent: { ...s.consent },
  };
}

export function toSessionInput(
  v: SessionValues,
  status: InformantSession["status"] = "draft",
): SessionInput {
  const online = v.mode === "online";
  return {
    needId: v.needId,
    topic: v.topic,
    isOnline: online,
    place: v.place || undefined,
    onlineLink: online ? v.onlineLink : undefined,
    startsAt: wibInputToIso(v.startsAt),
    endsAt: wibInputToIso(v.endsAt),
    slots: v.slots,
    status,
    consent: v.consent,
  };
}

export function withStatus(s: InformantSession, status: InformantSession["status"]) {
  return toSessionInput(sessionValues(s), status);
}
