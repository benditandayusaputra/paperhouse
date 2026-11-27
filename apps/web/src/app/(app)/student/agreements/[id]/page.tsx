import { Suspense } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { AgreementReview } from "./agreement-review";

export const instant = false;

export default function AgreementReviewPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AgreementReview />
    </Suspense>
  );
}
