import { useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";

export function useDraftFromPaste(projectId: string) {
  return useMutation({
    mutationFn: async (message: string) =>
      unwrap(
        await api.POST("/owner/projects/{projectId}/paste-drafts", {
          params: { path: { projectId } },
          body: { message },
        }),
      ).data,
  });
}
