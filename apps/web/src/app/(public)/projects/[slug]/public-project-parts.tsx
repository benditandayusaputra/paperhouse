"use client";

import { Globe } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/i18n/i18n";

export function PublicProjectBanner({ slug }: { slug: string }) {
  const t = useT();
  return (
    <div className="dotgrid border-b border-border">
      <div className="mx-auto flex max-w-content flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-6">
        <span className="flex items-center gap-2 text-body-sm text-text-muted">
          <Globe aria-hidden size={20} strokeWidth={1.75} />
          {t("Public project page. Anyone with the link can see what this project needs.")}
        </span>
        <span className="font-mono text-mono break-all text-text-muted">/projects/{slug}</span>
      </div>
    </div>
  );
}

export function ProjectLoading() {
  const t = useT();
  return (
    <main
      aria-busy="true"
      aria-label={t("Loading project")}
      className="mx-auto flex w-full max-w-content flex-col gap-4 px-4 pt-10 md:px-6"
    >
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-10 w-3/4" />
      <Skeleton className="h-96 w-full rounded-card" />
    </main>
  );
}
