import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { Schemas } from "@/lib/api/types";
import type { FundingGoal } from "./model";

export const fundingKeys = {
  goals: (projectId: string) => ["funding", "goals", projectId] as const,
  pledges: (goalId: string) => ["funding", "pledges", goalId] as const,
  publicGoal: (goalId: string) => ["funding", "public", goalId] as const,
};

export function useFundingGoals(projectId: string | undefined) {
  return useQuery({
    queryKey: fundingKeys.goals(projectId ?? ""),
    enabled: Boolean(projectId),
    queryFn: async () =>
      unwrap(
        await api.GET("/owner/projects/{projectId}/funding-goals", {
          params: { path: { projectId: projectId! } },
        }),
      ).data,
  });
}

export function useCreateGoal(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: Schemas["FundingGoalInput"]) =>
      unwrap(
        await api.POST("/owner/projects/{projectId}/funding-goals", {
          params: { path: { projectId } },
          body,
        }),
      ).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: fundingKeys.goals(projectId) }),
  });
}

export function useUpdateGoal(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      goalId,
      body,
    }: {
      goalId: string;
      body: Schemas["FundingGoalInput"] & { status?: FundingGoal["status"] };
    }) =>
      unwrap(
        await api.PATCH("/owner/funding-goals/{goalId}", {
          params: { path: { goalId } },
          body,
        }),
      ).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: fundingKeys.goals(projectId) }),
  });
}

export function usePledges(goalId: string) {
  return useQuery({
    queryKey: fundingKeys.pledges(goalId),
    queryFn: async () =>
      unwrap(
        await api.GET("/owner/funding-goals/{goalId}/pledges", {
          params: { path: { goalId } },
        }),
      ).data,
  });
}

export function usePublicGoal(goalId: string) {
  return useQuery({
    queryKey: fundingKeys.publicGoal(goalId),
    queryFn: async () =>
      unwrap(await api.GET("/public/funding-goals/{goalId}", { params: { path: { goalId } } }))
        .data,
  });
}

export function usePublicProjectHeading(slug: string) {
  return useQuery({
    queryKey: ["funding", "project", slug],
    queryFn: async () =>
      unwrap(await api.GET("/public/projects/{slug}", { params: { path: { slug } } })).data,
    select: (p) => ({ title: p.title, owner: p.owner.name }),
  });
}

export function usePledge(goalId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: Schemas["PledgeInput"]) =>
      unwrap(
        await api.POST("/public/funding-goals/{goalId}/pledges", {
          params: { path: { goalId } },
          body,
        }),
      ).data,
    onSuccess: (goal) => queryClient.setQueryData(fundingKeys.publicGoal(goalId), goal),
  });
}
