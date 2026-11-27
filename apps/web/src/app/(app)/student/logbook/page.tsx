"use client";

import { Suspense } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { useT } from "@/i18n/i18n";
import { Logbook } from "./logbook";

export default function LogbookPage() {
  const t = useT();
  return (
    <Suspense fallback={<PageSkeleton label={t("Loading logbook")} />}>
      <Logbook />
    </Suspense>
  );
}
