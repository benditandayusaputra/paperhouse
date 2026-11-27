import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { Schemas } from "@/lib/api/types";

export type Notification = Schemas["Notification"];

export function useNotifications(pageSize = 20) {
  return useQuery({
    queryKey: ["notifications", pageSize],
    queryFn: async () =>
      unwrap(await api.GET("/notifications", { params: { query: { pageSize } } })),
  });
}

export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: { ids: string[] } | { all: true }) => {
      const { error, response } = await api.POST("/notifications/read", { body });
      if (error) unwrap({ error, response });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["me"] });
    },
  });
}
