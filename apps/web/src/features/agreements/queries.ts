import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { ApiError, unwrap } from "@/lib/api/errors";
import type { Schemas } from "@/lib/api/types";

export type Agreement = Schemas["Agreement"];
export type AgreementVersion = Schemas["AgreementVersion"];

const path = (agreementId: string) => ({ params: { path: { agreementId } } });

export function useAgreements(as: "student" | "owner") {
  return useQuery({
    queryKey: ["agreements", as],
    queryFn: async () => unwrap(await api.GET("/agreements", { params: { query: { as } } })).data,
  });
}

export function useAgreement(agreementId: string) {
  return useQuery({
    queryKey: ["agreement", agreementId],
    queryFn: async () => unwrap(await api.GET("/agreements/{agreementId}", path(agreementId))).data,
  });
}

function useAgreementMutation<T>(
  agreementId: string,
  run: (input: T) => Promise<{ data: Agreement }>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: T) => (await run(input)).data,
    onSuccess: (agreement) => {
      queryClient.setQueryData(["agreement", agreementId], agreement);
      queryClient.invalidateQueries({ queryKey: ["agreements"] });
      queryClient.invalidateQueries({ queryKey: ["entries", agreementId] });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        queryClient.invalidateQueries({ queryKey: ["agreement", agreementId] });
      }
    },
  });
}

export function useSaveDraft(agreementId: string) {
  return useAgreementMutation(agreementId, async (body: Schemas["AgreementDraftInput"]) =>
    unwrap(await api.PUT("/owner/agreements/{agreementId}/draft", { ...path(agreementId), body })),
  );
}

export function useSendAgreement(agreementId: string) {
  return useAgreementMutation(agreementId, async (version: number) =>
    unwrap(
      await api.POST("/owner/agreements/{agreementId}/send", {
        ...path(agreementId),
        body: { version },
      }),
    ),
  );
}

export function useApproveAgreement(agreementId: string) {
  return useAgreementMutation(agreementId, async (version: number) =>
    unwrap(
      await api.POST("/student/agreements/{agreementId}/approve", {
        ...path(agreementId),
        body: { version },
      }),
    ),
  );
}

export function useRequestChange(agreementId: string) {
  return useAgreementMutation(agreementId, async (body: { version: number; note: string }) =>
    unwrap(
      await api.POST("/student/agreements/{agreementId}/request-change", {
        ...path(agreementId),
        body,
      }),
    ),
  );
}
