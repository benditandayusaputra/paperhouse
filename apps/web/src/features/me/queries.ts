import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const { data, error } = await api.GET("/me");
      if (error) throw error;
      return data.data;
    },
  });
}
