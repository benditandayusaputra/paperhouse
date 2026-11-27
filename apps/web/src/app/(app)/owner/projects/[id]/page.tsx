import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { OwnerProjectDetail } from "@/features/projects/owner-project";

export const instant = false;

export const metadata: Metadata = { title: "Project · PaperHouse" };

export default function OwnerProjectPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading project" />}>
      <OwnerProjectDetail />
    </Suspense>
  );
}
