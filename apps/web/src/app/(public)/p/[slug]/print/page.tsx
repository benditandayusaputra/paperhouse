import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicSkeleton } from "@/features/portfolio/public-states";
import { getPublicPortfolio } from "@/features/portfolio/public-api";
import { PrintView } from "./print-view";

export const metadata: Metadata = {
  title: "Printed portfolio · PaperHouse",
  robots: { index: false, follow: false },
};

async function PrintPortfolio({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <PrintView data={await getPublicPortfolio(slug)} />;
}

export default function PrintPortfolioPage({ params }: PageProps<"/p/[slug]/print">) {
  return (
    <Suspense
      fallback={
        <PublicSkeleton label="Loading portfolio" className="mx-auto w-full max-w-3xl px-4 py-10" />
      }
    >
      <PrintPortfolio params={params} />
    </Suspense>
  );
}
