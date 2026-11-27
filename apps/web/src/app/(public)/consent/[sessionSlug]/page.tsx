import type { Metadata } from "next";
import { Suspense } from "react";
import { ConsentView } from "@/features/consent/consent-view";

export const metadata: Metadata = {
  title: "Informant consent · PaperHouse",
  robots: { index: false, follow: false },
};

async function Consent({ params }: { params: Promise<{ sessionSlug: string }> }) {
  const { sessionSlug } = await params;
  return <ConsentView slug={sessionSlug} />;
}

export default function ConsentPage({ params }: PageProps<"/consent/[sessionSlug]">) {
  return (
    <Suspense>
      <Consent params={params} />
    </Suspense>
  );
}
