import { Suspense } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { AgreementBuilder } from "./agreement-builder";

export default function AgreementBuilderPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AgreementBuilder />
    </Suspense>
  );
}
