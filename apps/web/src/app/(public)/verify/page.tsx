import type { Metadata } from "next";
import Link from "next/link";
import { VerificationSeal } from "@/components/domain/verification-seal";
import { VerifyLookup } from "@/features/portfolio/verify-lookup";
import { demoPortfolioSlug } from "@/lib/demo";

export const metadata: Metadata = { title: "Verify a record · PaperHouse" };

export default function VerifyLanding() {
  return (
    <main id="main" className="dotgrid flex flex-1 items-start justify-center px-4 py-16">
      <div className="flex w-full max-w-[560px] flex-col items-center gap-6 text-center">
        <VerificationSeal size="lg" />
        <h1 className="text-h2 text-ink-navy md:text-h1">Verify a record</h1>
        <p className="text-text-muted">
          Scan the QR code on a portfolio, or paste its link below. PaperHouse checks the signature
          and shows whether anything changed since signing. No account needed.
        </p>
        <VerifyLookup />
        <Link
          href={`/verify/${demoPortfolioSlug}`}
          className="flex min-h-11 items-center text-body-sm font-medium text-paper-blue hover:underline"
        >
          Try the demo record
        </Link>
      </div>
    </main>
  );
}
