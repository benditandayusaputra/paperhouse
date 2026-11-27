import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { PortfolioView } from "./portfolio-view";

export const metadata: Metadata = {
  title: "Verified research portfolio · PaperHouse",
  robots: { index: false, follow: false },
};

export default function PublicPortfolioPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading portfolio" />}>
      <PortfolioView />
    </Suspense>
  );
}
