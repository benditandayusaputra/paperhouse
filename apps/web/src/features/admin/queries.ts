import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { Schemas } from "@/lib/api/types";

export type CampusDomain = Schemas["CampusDomain"];
export type AdminUser = Schemas["AdminUser"];
export type AuditEvent = Schemas["AuditEvent"];
export type AuditAction = Schemas["AuditAction"];

export type AuditQuery = {
  action?: AuditAction[];
  actorId?: string;
  from?: string;
  to?: string;
  q?: string;
  page?: number;
};

export function useDomains() {
  return useQuery({
    queryKey: ["admin", "domains"],
    queryFn: async () => unwrap(await api.GET("/admin/domains")).data,
  });
}

export function useBlockedSignins() {
  return useQuery({
    queryKey: ["admin", "blocked"],
    queryFn: async () => unwrap(await api.GET("/admin/blocked-signins")).data,
  });
}

export function useAddDomain() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: { domain: string; audience: "students" | "staff" }) =>
      unwrap(await api.POST("/admin/domains", { body })).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin", "domains"] }),
  });
}

export function useRemoveDomain() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ domain, confirm }: { domain: string; confirm: string }) => {
      const { error, response } = await api.DELETE("/admin/domains/{domain}", {
        params: { path: { domain } },
        body: { confirm },
      });
      if (error) unwrap({ error, response });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin", "domains"] }),
  });
}

export function useAdminUsers(q: string, page: number, pageSize = 20) {
  return useQuery({
    queryKey: ["admin", "users", q, page, pageSize],
    queryFn: async () =>
      unwrap(
        await api.GET("/admin/users", { params: { query: { q: q || undefined, page, pageSize } } }),
      ),
    placeholderData: keepPreviousData,
  });
}

export function useAuditLog(query: AuditQuery) {
  return useQuery({
    queryKey: ["admin", "audit", query],
    queryFn: async () =>
      unwrap(
        await api.GET("/admin/audit", {
          params: { query: { ...query, action: query.action?.length ? query.action : undefined } },
          querySerializer: { array: { style: "form", explode: false } },
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

export function auditCsvHref(query: AuditQuery) {
  const params = new URLSearchParams();
  if (query.action?.length) params.set("action", query.action.join(","));
  for (const key of ["actorId", "from", "to", "q"] as const) {
    const value = query[key];
    if (value) params.set(key, value);
  }
  const search = params.toString();
  return `/api/v1/admin/audit.csv${search ? `?${search}` : ""}`;
}
