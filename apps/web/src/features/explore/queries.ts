import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { Schemas } from "@/lib/api/types";
import { pageSize, type ExploreFilters } from "./filters";

export type NeedCardData = Schemas["NeedCard"];

export function useExplore(filters: ExploreFilters) {
  return useQuery({
    queryKey: ["needs", filters],
    placeholderData: keepPreviousData,
    queryFn: async () =>
      unwrap(
        await api.GET("/needs", {
          params: {
            query: {
              q: filters.q || undefined,
              type: filters.types.length ? filters.types : undefined,
              skill: filters.skill || undefined,
              maxHours: filters.maxHours,
              maxWeeks: filters.maxWeeks,
              faculty: filters.faculty || undefined,
              workMode: filters.workMode,
              sort: filters.sort,
              page: filters.page,
              pageSize,
            },
          },
          querySerializer: { array: { style: "form", explode: false } },
        }),
      ),
  });
}
