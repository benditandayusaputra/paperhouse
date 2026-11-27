"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/i18n/i18n";

export function PageSkeleton({ label = "Loading" }: { label?: string }) {
  const t = useT();
  return (
    <div role="status" aria-busy="true" aria-label={t(label)} className="flex flex-col gap-4">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-10 w-80 max-w-full" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    </div>
  );
}
