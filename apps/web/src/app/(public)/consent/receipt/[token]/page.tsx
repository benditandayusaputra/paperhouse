import type { Metadata } from "next";
import { Suspense } from "react";
import { ReceiptView } from "@/features/consent/receipt-view";

export const metadata: Metadata = {
  title: "Consent receipt · PaperHouse",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

async function Receipt({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ReceiptView token={token} />;
}

export default function ReceiptPage({ params }: PageProps<"/consent/receipt/[token]">) {
  return (
    <Suspense>
      <Receipt params={params} />
    </Suspense>
  );
}
