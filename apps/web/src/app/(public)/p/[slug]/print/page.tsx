import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { PrintView } from "./print-view";

export const metadata: Metadata = {
  title: "Printed portfolio · PaperHouse",
  robots: { index: false, follow: false },
};

export default function PrintPortfolioPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading portfolio" />}>
      <PrintView />
    </Suspense>
  );
}
