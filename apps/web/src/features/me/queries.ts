import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => unwrap(await api.GET("/me")).data,
    retry: false,
  });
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
