import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, readCookie } from "@/lib/api/client";
import { ApiError, unwrap } from "@/lib/api/errors";
import type { Schemas } from "@/lib/api/types";
import { useOwnerProjects } from "@/features/projects/queries";

export type StudentApplication = Schemas["StudentApplication"];
export type ApplicationStatus = Schemas["ApplicationStatus"];
export type ApplicantSummary = Schemas["ApplicantSummary"];
export type ApplicantDetail = Schemas["ApplicantDetail"];
export type ApplicationTab = "all" | "active" | "closed";
export type FileMeta = Schemas["FileMeta"];

export const applicationKeys = {
  all: ["applications"] as const,
  mine: (tab: ApplicationTab) => ["applications", tab] as const,
  need: (needId: string) => ["applications", "need", needId] as const,
  detail: (id: string) => ["applications", "detail", id] as const,
};

export function useStudentProject(slug: string) {
  return useQuery({
    queryKey: ["project", slug],
    queryFn: async () =>
      unwrap(await api.GET("/student/projects/{slug}", { params: { path: { slug } } })).data,
  });
}

export function useApply(needId: string, slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: Schemas["ApplicationInput"]) =>
      unwrap(
        await api.POST("/needs/{needId}/applications", {
          params: { path: { needId } },
          body,
        }),
      ).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", slug] });
      queryClient.invalidateQueries({ queryKey: ["needs"] });
      queryClient.invalidateQueries({ queryKey: applicationKeys.all });
    },
  });
}

export async function uploadCv(file: File): Promise<FileMeta> {
  return uploadFile(file, "cv", "We could not upload your CV. Try again.");
}

export async function uploadFile(
  file: File,
  purpose: "cv" | "evidence" | "avatar" | "cover",
  fallback: string,
): Promise<FileMeta> {
  const form = new FormData();
  form.set("file", file);
  form.set("purpose", purpose);
  const token = readCookie("ph_csrf");
  const response = await fetch("/api/v1/files", {
    method: "POST",
    body: form,
    credentials: "include",
    headers: token ? { "X-CSRF-Token": token } : undefined,
  });
  const body = await response.json().catch(() => undefined);
  if (!response.ok) {
    const error = body?.error;
    throw new ApiError(
      response.status,
      error?.code ?? "internal",
      error?.fields?.file ?? error?.message ?? fallback,
      error?.fields ?? {},
      error?.requestId,
    );
  }
  return body.data as FileMeta;
}

export function useMyApplications(tab: ApplicationTab) {
  return useQuery({
    queryKey: applicationKeys.mine(tab),
    queryFn: async () =>
      unwrap(await api.GET("/student/applications", { params: { query: { tab } } })),
  });
}

export function useWithdraw() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (applicationId: string) =>
      unwrap(
        await api.POST("/student/applications/{applicationId}/withdraw", {
          params: { path: { applicationId } },
        }),
      ).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: applicationKeys.all });
      queryClient.invalidateQueries({ queryKey: ["project"] });
      queryClient.invalidateQueries({ queryKey: ["needs"] });
    },
  });
}

export type OwnerNeed = {
  need: Schemas["Need"];
  project: { id: string; title: string; applicantCount: number };
};

export function useOwnerAssistantNeeds() {
  const list = useOwnerProjects();
  const published = (list.data?.data ?? []).filter((p) => p.status !== "draft");
  const details = useQueries({
    queries: published.map((p) => ({
      queryKey: ["ownerProject", p.id],
      queryFn: async () =>
        unwrap(
          await api.GET("/owner/projects/{projectId}", {
            params: { path: { projectId: p.id } },
          }),
        ).data,
    })),
  });
  const needs: OwnerNeed[] = details.flatMap((d) =>
    d.data
      ? d.data.needs
          .filter((n) => n.type === "assistant" && n.status !== "draft")
          .map((need) => ({
            need,
            project: {
              id: d.data.id,
              title: d.data.title,
              applicantCount: published.find((p) => p.id === d.data.id)?.applicantCount ?? 0,
            },
          }))
      : [],
  );
  return {
    needs,
    isPending: list.isPending || details.some((d) => d.isPending),
    isError: list.isError || details.some((d) => d.isError),
    error: list.error ?? details.find((d) => d.error)?.error,
    refetch: () => {
      list.refetch();
      details.forEach((d) => d.refetch());
    },
  };
}

function needApplicantsQuery(needId: string) {
  return {
    queryKey: applicationKeys.need(needId),
    queryFn: async () =>
      unwrap(
        await api.GET("/owner/needs/{needId}/applications", {
          params: { path: { needId } },
        }),
      ).data,
  };
}

export function useApplicants(needId: string | undefined) {
  return useQuery({ ...needApplicantsQuery(needId ?? ""), enabled: Boolean(needId) });
}

export const awaitingDecision = (status: ApplicationStatus) =>
  status === "submitted" || status === "shortlisted";

export function useNeedApplicantLists(needIds: string[]) {
  return useQueries({ queries: needIds.map(needApplicantsQuery) });
}

export function useAwaitingDecisionCounts(needIds: string[]) {
  const results = useQueries({ queries: needIds.map(needApplicantsQuery) });
  return new Map(
    needIds.map((id, i) => [
      id,
      (results[i]?.data ?? []).filter((a) => awaitingDecision(a.status)).length,
    ]),
  );
}

export function useApplicant(id: string | undefined) {
  return useQuery({
    queryKey: applicationKeys.detail(id ?? ""),
    enabled: Boolean(id),
    queryFn: async () =>
      unwrap(
        await api.GET("/owner/applications/{applicationId}", {
          params: { path: { applicationId: id! } },
        }),
      ).data,
  });
}

function useInvalidateApplicants() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: applicationKeys.all });
    queryClient.invalidateQueries({ queryKey: ["ownerProject"] });
    queryClient.invalidateQueries({ queryKey: ["ownerProjects"] });
    queryClient.invalidateQueries({ queryKey: ["ownerDashboard"] });
  };
}

export function useDecide(applicationId: string) {
  const done = useInvalidateApplicants();
  return useMutation({
    mutationFn: async (body: { action: "shortlist" | "decline" | "accept"; reason?: string }) =>
      unwrap(
        await api.POST("/owner/applications/{applicationId}/decision", {
          params: { path: { applicationId } },
          body,
        }),
      ).data,
    onSuccess: done,
  });
}

export function useBulkDecide() {
  const done = useInvalidateApplicants();
  return useMutation({
    mutationFn: async (body: { ids: string[]; action: "shortlist" | "decline"; reason?: string }) =>
      unwrap(await api.POST("/owner/applications/bulk-decision", { body })).data,
    onSuccess: done,
  });
}
