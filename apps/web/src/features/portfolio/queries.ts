import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { Schemas } from "@/lib/api/types";

export type PortfolioManager = Schemas["PortfolioManager"];
export type PublicPortfolio = Schemas["PublicPortfolio"];

export function usePortfolio() {
  return useQuery({
    queryKey: ["portfolio"],
    queryFn: async () => unwrap(await api.GET("/student/portfolio")).data,
  });
}

function usePortfolioMutation<T>(run: (input: T) => Promise<PortfolioManager>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (data) => queryClient.setQueryData(["portfolio"], data),
  });
}

export function useSetPublicEntries() {
  return usePortfolioMutation(
    async (entryIds: string[]) =>
      unwrap(await api.PUT("/student/portfolio/public-entries", { body: { entryIds } })).data,
  );
}

export function useSignPortfolio() {
  return usePortfolioMutation(async () => unwrap(await api.POST("/student/portfolio/sign")).data);
}

export function useRevokePortfolio() {
  return usePortfolioMutation(async () => unwrap(await api.POST("/student/portfolio/revoke")).data);
}
