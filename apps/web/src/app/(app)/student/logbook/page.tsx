import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { Logbook } from "./logbook";

export const instant = false;

export const metadata: Metadata = { title: "Logbook · PaperHouse" };

export default function LogbookPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading logbook" />}>
      <Logbook />
    </Suspense>
  );
}
