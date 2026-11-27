import type { Schemas } from "@/lib/api/types";

type NeedType = Schemas["NeedType"];
type WorkMode = Schemas["WorkMode"];

export type ExploreFilters = {
  q: string;
  types: NeedType[];
  skill: string;
  maxHours?: number;
  maxWeeks?: number;
  faculty: string;
  workMode?: WorkMode;
  sort: "match" | "newest";
  page: number;
};

export const pageSize = 10;

const needTypes: NeedType[] = ["assistant", "informant", "funds", "resources"];
const workModes: WorkMode[] = ["onsite", "remote", "both"];

function positive(value: string | null, max: number) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : undefined;
}

export function parseFilters(params: URLSearchParams): ExploreFilters {
  const types = (params.get("type") ?? "")
    .split(",")
    .filter((t): t is NeedType => needTypes.includes(t as NeedType));
  const workMode = params.get("workMode") as WorkMode | null;
  return {
    q: (params.get("q") ?? "").trim().slice(0, 80),
    types,
    skill: (params.get("skill") ?? "").slice(0, 40),
    maxHours: positive(params.get("maxHours"), 40),
    maxWeeks: positive(params.get("maxWeeks"), 52),
    faculty: params.get("faculty") ?? "",
    workMode: workMode && workModes.includes(workMode) ? workMode : undefined,
    sort: params.get("sort") === "newest" ? "newest" : "match",
    page: positive(params.get("page"), 1000) ?? 1,
  };
}

export function filtersToSearch(filters: ExploreFilters) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.types.length) params.set("type", filters.types.join(","));
  if (filters.skill) params.set("skill", filters.skill);
  if (filters.maxHours) params.set("maxHours", String(filters.maxHours));
  if (filters.maxWeeks) params.set("maxWeeks", String(filters.maxWeeks));
  if (filters.faculty) params.set("faculty", filters.faculty);
  if (filters.workMode) params.set("workMode", filters.workMode);
  if (filters.sort === "newest") params.set("sort", "newest");
  if (filters.page > 1) params.set("page", String(filters.page));
  return params.toString();
}

export function hasFilters(filters: ExploreFilters) {
  return Boolean(
    filters.q ||
    filters.types.length ||
    filters.skill ||
    filters.maxHours ||
    filters.maxWeeks ||
    filters.faculty ||
    filters.workMode,
  );
}

export const clearedFilters = (sort: ExploreFilters["sort"]): ExploreFilters => ({
  q: "",
  types: [],
  skill: "",
  faculty: "",
  sort,
  page: 1,
});
