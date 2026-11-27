import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { Schemas } from "@/lib/api/types";
import { compressImage } from "@/lib/image";
import { uploadFile } from "@/features/applications/queries";

export type OwnerProject = Schemas["Project"];
export type ProjectSummary = Schemas["ProjectSummary"];
export type OwnerDashboard = Schemas["OwnerDashboard"];

export const projectKeys = {
  owned: ["ownerProjects"] as const,
  one: (id: string) => ["ownerProject", id] as const,
  dashboard: ["ownerDashboard"] as const,
};

export function useOwnerProject(id: string | undefined) {
  return useQuery({
    queryKey: projectKeys.one(id ?? ""),
    enabled: Boolean(id),
    queryFn: async () =>
      unwrap(await api.GET("/owner/projects/{projectId}", { params: { path: { projectId: id! } } }))
        .data,
  });
}

export function useOwnerProjects() {
  return useQuery({
    queryKey: projectKeys.owned,
    queryFn: async () =>
      unwrap(await api.GET("/owner/projects", { params: { query: { pageSize: 100 } } })),
  });
}

export function useOwnerDashboard() {
  return useQuery({
    queryKey: projectKeys.dashboard,
    queryFn: async () => unwrap(await api.GET("/owner/dashboard")).data,
  });
}

function useInvalidateProjects() {
  const queryClient = useQueryClient();
  return (project: OwnerProject) => {
    queryClient.setQueryData(projectKeys.one(project.id), project);
    queryClient.invalidateQueries({ queryKey: projectKeys.owned });
    queryClient.invalidateQueries({ queryKey: projectKeys.dashboard });
  };
}

export function useSaveProject(id: string | undefined) {
  const done = useInvalidateProjects();
  return useMutation({
    mutationFn: async (body: Schemas["ProjectInput"]) =>
      id
        ? unwrap(
            await api.PATCH("/owner/projects/{projectId}", {
              params: { path: { projectId: id } },
              body,
            }),
          ).data
        : unwrap(await api.POST("/owner/projects", { body })).data,
    onSuccess: done,
  });
}

export function usePublishProject(id: string) {
  const done = useInvalidateProjects();
  return useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST("/owner/projects/{projectId}/publish", {
          params: { path: { projectId: id } },
        }),
      ).data,
    onSuccess: done,
  });
}

export function useSaveNeed(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ needId, body }: { needId?: string; body: Schemas["NeedInput"] }) =>
      needId
        ? unwrap(await api.PATCH("/owner/needs/{needId}", { params: { path: { needId } }, body }))
            .data
        : unwrap(
            await api.POST("/owner/projects/{projectId}/needs", {
              params: { path: { projectId } },
              body,
            }),
          ).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectKeys.one(projectId) });
      queryClient.invalidateQueries({ queryKey: projectKeys.owned });
      queryClient.invalidateQueries({ queryKey: projectKeys.dashboard });
    },
  });
}

export function useSetCover(projectId: string) {
  const done = useInvalidateProjects();
  return useMutation({
    mutationFn: async (file: File) => {
      const meta = await uploadFile(
        await compressImage(file),
        "cover",
        "We could not upload the cover photo. Try again.",
      );
      return unwrap(
        await api.PUT("/owner/projects/{projectId}/cover", {
          params: { path: { projectId } },
          body: { fileId: meta.id },
        }),
      ).data;
    },
    onSuccess: done,
  });
}

export function useRemoveCover(projectId: string) {
  const done = useInvalidateProjects();
  return useMutation({
    mutationFn: async () =>
      unwrap(
        await api.DELETE("/owner/projects/{projectId}/cover", {
          params: { path: { projectId } },
        }),
      ).data,
    onSuccess: done,
  });
}
