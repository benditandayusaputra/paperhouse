import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { Schemas } from "@/lib/api/types";
import type { SessionInput } from "./schema";

export type ConsentRecord = Schemas["ConsentRecord"];
export type ConsentReceipt = Schemas["ConsentReceipt"];
export type PublicSession = Schemas["PublicSession"];
export type ConsentStatus = ConsentRecord["status"];

const keys = {
  sessions: (projectId: string) => ["consent", "sessions", projectId] as const,
  records: (projectId: string) => ["consent", "records", projectId] as const,
  publicSession: (slug: string) => ["consent", "public", slug] as const,
  receipt: (token: string) => ["consent", "receipt", token] as const,
};

export function useSessions(projectId: string | undefined) {
  return useQuery({
    queryKey: keys.sessions(projectId ?? ""),
    enabled: Boolean(projectId),
    queryFn: async () =>
      unwrap(
        await api.GET("/owner/projects/{projectId}/sessions", {
          params: { path: { projectId: projectId! } },
        }),
      ).data,
  });
}

export function useSaveSession(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ sessionId, body }: { sessionId?: string; body: SessionInput }) =>
      sessionId
        ? unwrap(
            await api.PATCH("/owner/sessions/{sessionId}", {
              params: { path: { sessionId } },
              body,
            }),
          ).data
        : unwrap(
            await api.POST("/owner/projects/{projectId}/sessions", {
              params: { path: { projectId } },
              body,
            }),
          ).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.sessions(projectId) }),
  });
}

export function useConsents(projectId: string | undefined, status?: ConsentStatus) {
  return useQuery({
    queryKey: [...keys.records(projectId ?? ""), status ?? "all"],
    enabled: Boolean(projectId),
    queryFn: async () =>
      unwrap(
        await api.GET("/owner/projects/{projectId}/consents", {
          params: { path: { projectId: projectId! }, query: { status } },
        }),
      ).data,
  });
}

export function consentsCsvHref(projectId: string, status?: ConsentStatus) {
  return `/api/v1/owner/projects/${projectId}/consents.csv${status ? `?status=${status}` : ""}`;
}

export function usePublicSession(slug: string) {
  return useQuery({
    queryKey: keys.publicSession(slug),
    retry: false,
    queryFn: async () =>
      unwrap(await api.GET("/public/sessions/{slug}", { params: { path: { slug } } })).data,
  });
}

export function useGiveConsent(slug: string) {
  return useMutation({
    mutationFn: async (consentVersion: string) =>
      unwrap(
        await api.POST("/public/sessions/{slug}/consents", {
          params: { path: { slug } },
          body: { agree: true, consentVersion },
        }),
      ).data,
  });
}

export function useReceipt(token: string) {
  return useQuery({
    queryKey: keys.receipt(token),
    retry: false,
    queryFn: async () =>
      unwrap(await api.GET("/public/consents/{token}", { params: { path: { token } } })).data,
  });
}

export function useWithdrawConsent(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      unwrap(await api.POST("/public/consents/{token}/withdraw", { params: { path: { token } } }))
        .data,
    onSuccess: (data) => queryClient.setQueryData(keys.receipt(token), data),
  });
}
