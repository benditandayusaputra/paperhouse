import { Suspense } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { AgreementReview } from "./agreement-review";

export default function AgreementReviewPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AgreementReview />
    </Suspense>
  );
}
