import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { VerifyView } from "./verify-view";

export const metadata: Metadata = {
  title: "Verify a record · PaperHouse",
  robots: { index: false, follow: false },
};

export default function VerifyPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Checking the record" />}>
      <VerifyView />
    </Suspense>
  );
}
