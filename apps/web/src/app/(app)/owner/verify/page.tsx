import { Suspense } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { VerifyQueue } from "./verify-queue";

export const instant = false;

export default function VerifyQueuePage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading queue" />}>
      <VerifyQueue />
    </Suspense>
  );
}
