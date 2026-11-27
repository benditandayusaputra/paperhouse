import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { Explore } from "@/features/explore/explore";

export const instant = false;

export const metadata: Metadata = { title: "Explore needs · PaperHouse" };

export default function ExplorePage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading needs" />}>
      <Explore />
    </Suspense>
  );
}
