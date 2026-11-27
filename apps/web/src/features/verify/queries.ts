import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { Schemas } from "@/lib/api/types";

export type VerifyResult = Schemas["VerifyResult"];

export function useVerifyResult(slug: string) {
  return useQuery({
    queryKey: ["verify", slug],
    queryFn: async () =>
      unwrap(await api.GET("/public/verify/{slug}", { params: { path: { slug } } })).data,
    staleTime: 0,
    retry: false,
  });
}
