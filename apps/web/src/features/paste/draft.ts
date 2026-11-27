import { creditRoles, needTypes } from "@/components/domain/need-card";
import { emptyNeed, type NeedFormValues } from "@/features/projects/schema";
import type { Schemas } from "@/lib/api/types";

export type PasteDraft = Schemas["PasteDraft"];
export type DraftField = Schemas["DraftField"];
export type DraftKey = keyof NonNullable<PasteDraft["fields"]>;

const requiredByType: Record<NeedFormValues["type"], DraftKey[]> = {
  assistant: [
    "type",
    "title",
    "creditRoles",
    "skills",
    "hoursPerWeek",
    "durationWeeks",
    "slots",
    "applyBy",
  ],
  informant: ["type", "title", "informantTarget", "sessionMinutes", "informantMode"],
  funds: ["type", "title"],
  resources: ["type", "title", "resourceItem", "resourceQtyNeeded"],
};

const numberKeys = [
  "hoursPerWeek",
  "durationWeeks",
  "slots",
  "informantTarget",
  "sessionMinutes",
  "resourceQtyNeeded",
] as const;

function present(field?: DraftField) {
  const v = field?.value;
  return v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && v.length === 0);
}

function list(value: unknown): string[] {
  const items = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  return items.map((s) => String(s).trim()).filter(Boolean);
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

export function fromDraft(draft: PasteDraft): { values: NeedFormValues; drafted: DraftKey[] } {
  const f = draft.fields ?? {};
  const values: NeedFormValues = {
    ...emptyNeed,
    type: oneOf(
      f.type?.value,
      needTypes.map((n) => n.type),
      emptyNeed.type,
    ),
    title: text(f.title?.value),
    creditRoles: list(f.creditRoles?.value).filter(
      (k): k is NeedFormValues["creditRoles"][number] => creditRoles.some((r) => r.key === k),
    ),
    skills: list(f.skills?.value).slice(0, 10),
    applyBy: text(f.applyBy?.value),
    informantMode: oneOf(
      f.informantMode?.value,
      ["online", "onsite", "both"] as const,
      emptyNeed.informantMode,
    ),
    resourceItem: text(f.resourceItem?.value),
  };
  for (const key of numberKeys) {
    const n = Number(f[key]?.value);
    values[key] = present(f[key]) && Number.isFinite(n) ? n : Number.NaN;
  }
  const drafted = (Object.keys(f) as DraftKey[]).filter((k) => f[k]?.aiDrafted && present(f[k]));
  return { values, drafted };
}

export function pendingConfirmations(
  type: NeedFormValues["type"],
  drafted: readonly DraftKey[],
  confirmed: ReadonlySet<DraftKey>,
) {
  const required = requiredByType[type].filter((k) => drafted.includes(k));
  return {
    required,
    pending: required.filter((k) => !confirmed.has(k)),
    missing: requiredByType[type].filter((k) => !drafted.includes(k)),
  };
}
