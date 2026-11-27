import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { getPublicPortfolio } from "@/features/portfolio/public-api";
import { PortfolioView } from "./portfolio-view";

export const metadata: Metadata = {
  title: "Verified research portfolio · PaperHouse",
  robots: { index: false, follow: false },
};

async function PublicPortfolio({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <PortfolioView data={await getPublicPortfolio(slug)} />;
}

export default function PublicPortfolioPage({ params }: PageProps<"/p/[slug]">) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-content px-4 py-10 md:px-6">
          <PageSkeleton label="Loading portfolio" />
        </main>
      }
    >
      <PublicPortfolio params={params} />
    </Suspense>
  );
}
