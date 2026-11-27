import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { Applicants } from "@/features/applications/applicants";

export const instant = false;

export const metadata: Metadata = { title: "Applicants · PaperHouse" };

export default function ApplicantsPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading applicants" />}>
      <Applicants />
    </Suspense>
  );
}
