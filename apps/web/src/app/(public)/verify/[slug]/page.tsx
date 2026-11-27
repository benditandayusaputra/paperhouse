import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { getVerifyResult } from "@/features/portfolio/public-api";
import { VerifyView } from "./verify-view";

export const metadata: Metadata = {
  title: "Verify a record · PaperHouse",
  robots: { index: false, follow: false },
};

async function Verify({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <VerifyView slug={slug} data={await getVerifyResult(slug)} />;
}

export default function VerifyPage({ params }: PageProps<"/verify/[slug]">) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-10 pb-16">
          <PageSkeleton label="Checking the record" />
        </main>
      }
    >
      <Verify params={params} />
    </Suspense>
  );
}
