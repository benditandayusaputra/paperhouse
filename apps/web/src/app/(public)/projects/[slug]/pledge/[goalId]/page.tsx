import type { Metadata } from "next";
import { Suspense } from "react";
import { PledgeSheet } from "@/features/funding/pledge-sheet";

export const metadata: Metadata = {
  title: "Pledge to a funding goal · PaperHouse",
  robots: { index: false, follow: false },
};

export default function PledgePage() {
  return (
    <Suspense>
      <PledgeSheet />
    </Suspense>
  );
}
