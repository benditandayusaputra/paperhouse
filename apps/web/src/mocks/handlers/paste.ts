import { delay, http, HttpResponse, type HttpHandler } from "msw";
import type { Schemas } from "@/lib/api/types";

const none = { aiDrafted: false, missingReason: "The message does not say" };

export function englishAssistantDraft(applyBy: string): Schemas["PasteDraft"] {
  return {
    id: "019a0000-0000-7000-8007-000000000004",
    model: "gemini-3.1-flash-lite",
    redactedMessage:
      "Looking for 1 research assistant (software) for our low-cost air quality sensor project. Arduino and basic Python needed. Around 4 hours a week for 6 weeks, onsite at the IoT lab. Apply by 5 Sept. DM Fajar .",
    fields: {
      type: { value: "assistant", sourcePhrase: "research assistant", aiDrafted: true },
      title: {
        value: "Research assistant, sensor software",
        sourcePhrase: "1 research assistant (software)",
        aiDrafted: true,
      },
      creditRoles: {
        value: ["investigation", "software"],
        sourcePhrase: "research assistant (software)",
        aiDrafted: true,
      },
      skills: {
        value: ["Arduino", "Python basics"],
        sourcePhrase: "Arduino and basic Python needed",
        aiDrafted: true,
      },
      hoursPerWeek: { value: 4, sourcePhrase: "Around 4 hours a week", aiDrafted: true },
      durationWeeks: { value: 6, sourcePhrase: "for 6 weeks", aiDrafted: true },
      slots: { value: 1, sourcePhrase: "Looking for 1", aiDrafted: true },
      applyBy: { value: applyBy, sourcePhrase: "Apply by 5 Sept", aiDrafted: true },
      startDate: none,
      informantTarget: none,
      sessionMinutes: none,
      informantMode: none,
      resourceItem: none,
      resourceQtyNeeded: none,
    },
  };
}

export const handlers: HttpHandler[] = [
  http.post("*/api/v1/owner/projects/:projectId/paste-drafts", async () => {
    await delay(600);
    return HttpResponse.json({ data: englishAssistantDraft("2026-12-30") });
  }),
];
