import { Suspense } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { Logbook } from "./logbook";

export default function LogbookPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading logbook" />}>
      <Logbook />
    </Suspense>
  );
}
