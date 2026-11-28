import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, readCookie } from "@/lib/api/client";
import { ApiError, unwrap } from "@/lib/api/errors";
import type { T } from "@/i18n/i18n";
import { translate } from "@/i18n/translate";
import type { Schemas } from "@/lib/api/types";

export type Entry = Schemas["Entry"];
export type QueueItem = Schemas["QueueItem"];

const retryServerErrors = (count: number, error: Error) =>
  count < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500);

function entriesQuery(agreementId: string) {
  return {
    queryKey: ["entries", agreementId],
    retry: retryServerErrors,
    queryFn: async () =>
      unwrap(
        await api.GET("/student/agreements/{agreementId}/entries", {
          params: { path: { agreementId } },
        }),
      ),
  };
}

export function useEntries(agreementId: string | undefined) {
  return useQuery({ ...entriesQuery(agreementId ?? ""), enabled: Boolean(agreementId) });
}

export function useEntriesFor(agreementIds: string[]) {
  return useQueries({ queries: agreementIds.map(entriesQuery) });
}

export function useEntry(entryId: string) {
  return useQuery({
    queryKey: ["entry", entryId],
    retry: retryServerErrors,
    queryFn: async () =>
      unwrap(await api.GET("/entries/{entryId}", { params: { path: { entryId } } })).data,
  });
}

function useInvalidateLogbook() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["entries"] });
    queryClient.invalidateQueries({ queryKey: ["entry"] });
    queryClient.invalidateQueries({ queryKey: ["verifyQueue"] });
    queryClient.invalidateQueries({ queryKey: ["portfolio"] });
  };
}

export function useCreateEntry(agreementId: string) {
  const invalidate = useInvalidateLogbook();
  return useMutation({
    mutationFn: async (body: Schemas["EntryInput"]) =>
      unwrap(
        await api.POST("/student/agreements/{agreementId}/entries", {
          params: { path: { agreementId }, header: { "Idempotency-Key": crypto.randomUUID() } },
          body,
        }),
      ).data,
    onSuccess: invalidate,
  });
}

export function useUpdateEntry() {
  const invalidate = useInvalidateLogbook();
  return useMutation({
    mutationFn: async ({ entryId, body }: { entryId: string; body: Schemas["EntryInput"] }) =>
      unwrap(await api.PATCH("/student/entries/{entryId}", { params: { path: { entryId } }, body }))
        .data,
    onSuccess: invalidate,
  });
}

export function useSubmitEntry() {
  const invalidate = useInvalidateLogbook();
  return useMutation({
    mutationFn: async (entryId: string) =>
      unwrap(await api.POST("/student/entries/{entryId}/submit", { params: { path: { entryId } } }))
        .data,
    onSuccess: invalidate,
  });
}

export async function uploadEvidence(file: File) {
  const body = new FormData();
  body.append("file", file);
  body.append("purpose", "evidence");
  return unwrap(
    await api.POST("/files", {
      body: { file: "", purpose: "evidence" },
      bodySerializer: () => body,
    }),
  ).data;
}

export type QueueStatus = "pending" | "verified" | "returned";

export function useVerifyQueue(status: QueueStatus = "pending", projectId?: string) {
  return useQuery({
    queryKey: ["verifyQueue", status, projectId ?? ""],
    queryFn: async () =>
      unwrap(
        await api.GET("/owner/verify-queue", {
          params: { query: { status, projectId: projectId || undefined } },
        }),
      ),
  });
}

export function useVerifyEntry() {
  const invalidate = useInvalidateLogbook();
  return useMutation({
    mutationFn: async (entryId: string) =>
      unwrap(await api.POST("/owner/entries/{entryId}/verify", { params: { path: { entryId } } }))
        .data,
    onSettled: invalidate,
  });
}

export function useBulkVerify() {
  const invalidate = useInvalidateLogbook();
  return useMutation({
    mutationFn: async (ids: string[]) =>
      unwrap(await api.POST("/owner/entries/bulk-verify", { body: { ids } })).data,
    onSettled: invalidate,
  });
}

const bulkReasons: Record<string, string> = {
  cannot_verify_own_entry: "you cannot verify your own entry",
  forbidden: "it is not in your projects",
  not_found: "it no longer exists",
  invalid_transition: "it is no longer waiting for verification",
};

export function bulkFailureText(
  item: QueueItem,
  errorCode?: string,
  t: T = (key, vars) => translate("en", key, vars),
) {
  const reason = t(bulkReasons[errorCode ?? ""] ?? "something went wrong, try again");
  return t("Week {week} for {name} was not verified: {reason}.", {
    week: item.entry.weekNo,
    name: item.student.name,
    reason,
  });
}

export function verifyOnPageHide(entryId: string) {
  const token = readCookie("ph_csrf");
  void fetch(`/api/v1/owner/entries/${entryId}/verify`, {
    method: "POST",
    keepalive: true,
    credentials: "include",
    headers: token ? { "X-CSRF-Token": token } : {},
  });
}

export function useReturnEntry() {
  const invalidate = useInvalidateLogbook();
  return useMutation({
    mutationFn: async ({ entryId, note }: { entryId: string; note: string }) =>
      unwrap(
        await api.POST("/owner/entries/{entryId}/return", {
          params: { path: { entryId } },
          body: { note },
        }),
      ).data,
    onSettled: invalidate,
  });
}
