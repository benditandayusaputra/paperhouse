"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { api } from "@/lib/api/client";

export function useNotificationStream(enabled: boolean) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled || typeof EventSource === "undefined") return;
    let source: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let poll: ReturnType<typeof setInterval> | undefined;
    let stopped = false;

    const refresh = () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["me"] });
    };
    const startPolling = () => {
      poll ??= setInterval(refresh, 60_000);
    };
    const stopPolling = () => {
      if (poll) clearInterval(poll);
      poll = undefined;
    };
    const connect = () => {
      if (stopped) return;
      source = new EventSource("/api/v1/notifications/stream", { withCredentials: true });
      source.addEventListener("ready", stopPolling);
      source.addEventListener("notifications", refresh);
      source.onerror = () => {
        startPolling();
        if (source?.readyState !== EventSource.CLOSED) return;
        source.close();
        retry = setTimeout(async () => {
          await api.GET("/me").catch(() => undefined);
          connect();
        }, 5_000);
      };
    };

    connect();
    return () => {
      stopped = true;
      source?.close();
      if (retry) clearTimeout(retry);
      stopPolling();
    };
  }, [enabled, queryClient]);
}
