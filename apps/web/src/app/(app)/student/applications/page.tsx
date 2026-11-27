import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { MyApplications } from "@/features/applications/my-applications";

export const instant = false;

export const metadata: Metadata = { title: "My applications · PaperHouse" };

export default function MyApplicationsPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading applications" />}>
      <MyApplications />
    </Suspense>
  );
}
