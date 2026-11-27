"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { I18nProvider } from "@/i18n/i18n";
import { useState, useSyncExternalStore, type ReactNode } from "react";

const mockMode = process.env.NEXT_PUBLIC_API_MOCK === "1" && process.env.NODE_ENV !== "production";

const MockGate = dynamic(() => import("@/mocks/mock-gate"), { ssr: false });

function MockMode({ children }: { children: ReactNode }) {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  return mounted ? <MockGate>{children}</MockGate> : null;
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>{mockMode ? <MockMode>{children}</MockMode> : children}</I18nProvider>
    </QueryClientProvider>
  );
}
