import { describe, expect, test } from "vitest";
import { englishAssistantDraft } from "@/mocks/handlers/paste";
import { needSchema } from "@/features/projects/schema";
import { fromDraft, pendingConfirmations, type DraftKey, type PasteDraft } from "./draft";

const draft = englishAssistantDraft("2026-12-30");

describe("F7 paste draft mapping", () => {
  test("F7_3 maps drafted fields into need form values", () => {
    const { values, drafted } = fromDraft(draft);
    expect(values).toMatchObject({
      type: "assistant",
      title: "Research assistant, sensor software",
      creditRoles: ["investigation", "software"],
      skills: ["Arduino", "Python basics"],
      hoursPerWeek: 4,
      durationWeeks: 6,
      slots: 1,
      applyBy: "2026-12-30",
    });
    expect(drafted).not.toContain("startDate");
    expect(drafted).toContain("hoursPerWeek");
    expect(needSchema.safeParse(values).success).toBe(true);
  });

  test("F7_3 leaves missing numbers empty so the owner must fill them", () => {
    const noHours: PasteDraft = {
      ...draft,
      fields: {
        ...draft.fields,
        hoursPerWeek: { aiDrafted: false, missingReason: "The message has no hours" },
      },
    };
    const { values, drafted } = fromDraft(noHours);
    expect(values.hoursPerWeek).toBeNaN();
    expect(drafted).not.toContain("hoursPerWeek");
    expect(needSchema.safeParse(values).success).toBe(false);
  });

  test("F7_3 drops unknown roles and invalid enums", () => {
    const odd: PasteDraft = {
      ...draft,
      fields: {
        ...draft.fields,
        type: { value: "volunteer", aiDrafted: true },
        creditRoles: { value: ["software", "coffee"], aiDrafted: true },
        skills: { value: "Arduino, Python basics", aiDrafted: true },
      },
    };
    const { values } = fromDraft(odd);
    expect(values.type).toBe("assistant");
    expect(values.creditRoles).toEqual(["software"]);
    expect(values.skills).toEqual(["Arduino", "Python basics"]);
  });
});

describe("F7 publish gate", () => {
  const { drafted } = fromDraft(draft);

  test("F7_4 blocks publishing until every required AI-drafted field is confirmed", () => {
    const none = pendingConfirmations("assistant", drafted, new Set());
    expect(none.required).toHaveLength(8);
    expect(none.pending).toHaveLength(8);

    const some = pendingConfirmations("assistant", drafted, new Set<DraftKey>(["type", "title"]));
    expect(some.pending).toHaveLength(6);

    const all = pendingConfirmations("assistant", drafted, new Set(none.required));
    expect(all.pending).toEqual([]);
  });

  test("F7_4 only asks for fields of the chosen need type", () => {
    const gate = pendingConfirmations("resources", drafted, new Set<DraftKey>(["type", "title"]));
    expect(gate.pending).toEqual([]);
    expect(gate.missing).toEqual(["resourceItem", "resourceQtyNeeded"]);
  });
});
