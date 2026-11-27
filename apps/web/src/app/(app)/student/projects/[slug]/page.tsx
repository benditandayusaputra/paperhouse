import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { StudentProject } from "@/features/applications/student-project";

export const instant = false;

export const metadata: Metadata = { title: "Project · PaperHouse" };

export default function StudentProjectPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading project" />}>
      <StudentProject />
    </Suspense>
  );
}
