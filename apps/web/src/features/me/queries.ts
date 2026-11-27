import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { api, createApiClient } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { Schemas } from "@/lib/api/types";
import { uploadFile } from "@/features/applications/queries";
import { homeFor } from "@/features/onboarding/schema";

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => unwrap(await api.GET("/me")).data,
    retry: false,
  });
}

const quietApi = createApiClient({ onUnauthenticated: () => undefined });

export function useSession() {
  return useQuery({
    queryKey: ["session"],
    queryFn: async () => {
      const result = await quietApi.GET("/me");
      return result.response.status === 401 ? null : unwrap(result).data;
    },
    retry: false,
    staleTime: 60_000,
  });
}

export function sessionHome(me: Schemas["Me"]) {
  return me.onboardedAt ? homeFor(me) : "/onboarding";
}

export function useConfig() {
  return useQuery({
    queryKey: ["config"],
    queryFn: async () => unwrap(await api.GET("/config")).data,
    staleTime: Infinity,
  });
}

export function useSetView() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (view: "student" | "owner") => {
      const { error, response } = await api.PATCH("/me/view", { body: { view } });
      if (error) unwrap({ error, response });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me"] }),
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: Schemas["ProfileInput"]) =>
      unwrap(await api.PATCH("/me/profile", { body })).data,
    onSuccess: (data) => queryClient.setQueryData(["me"], data),
  });
}

export function useUpdatePrivacy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: Schemas["PrivacyInput"]) =>
      unwrap(await api.PATCH("/me/privacy", { body })).data,
    onSuccess: (data) => queryClient.setQueryData(["me"], data),
  });
}

export function useLogoutAll() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error, response } = await api.POST("/auth/logout-all");
      if (error) unwrap({ error, response });
    },
    onSuccess: () => queryClient.clear(),
  });
}

export function useRequestDeletion() {
  return useMutation({
    mutationFn: async () => {
      const { error, response } = await api.POST("/me/deletion-request");
      if (error) unwrap({ error, response });
    },
  });
}

export function useReference(path: "/reference/programs" | "/reference/skills") {
  return useQuery({
    queryKey: ["reference", path],
    queryFn: async () => unwrap(await api.GET(path)).data,
    staleTime: Infinity,
    retry: false,
  });
}

export function useSignOut() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: async () => {
      const { error, response } = await api.POST("/auth/logout");
      if (error) unwrap({ error, response });
    },
    onSettled: () => {
      queryClient.clear();
      router.replace("/signin");
    },
  });
}

export function useSetAvatar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const meta = await uploadFile(file, "avatar", "We could not upload your photo. Try again.");
      return unwrap(await api.PUT("/me/avatar", { body: { fileId: meta.id } })).data;
    },
    onSuccess: (data) => queryClient.setQueryData(["me"], data),
  });
}

export function useRemoveAvatar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => unwrap(await api.DELETE("/me/avatar")).data,
    onSuccess: (data) => queryClient.setQueryData(["me"], data),
  });
}
