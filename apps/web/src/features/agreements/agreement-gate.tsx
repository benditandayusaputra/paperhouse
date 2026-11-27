"use client";

import { FileQuestion } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { ApiError, errorCode } from "@/lib/api/errors";
import { useAgreement, type Agreement } from "./queries";

type AgreementGateProps = {
  agreementId: string;
  backHref: string;
  children: (agreement: Agreement) => ReactNode;
};

export function AgreementGate({ agreementId, backHref, children }: AgreementGateProps) {
  const agreement = useAgreement(agreementId);
  if (agreement.isPending) return <PageSkeleton label="Loading agreement" />;
  if (agreement.isError) {
    if (agreement.error instanceof ApiError && agreement.error.status === 404) {
      return (
        <EmptyState
          icon={FileQuestion}
          title="We could not find this agreement"
          description="It may have been removed, or the link is wrong."
          action={
            <Button asChild variant="secondary">
              <Link href={backHref}>Back to agreements</Link>
            </Button>
          }
        />
      );
    }
    return (
      <ErrorState
        title="We could not load this agreement"
        description="Check your connection and try again."
        code={errorCode("AGR", agreement.error)}
        action={
          <Button variant="secondary" size="sm" onClick={() => agreement.refetch()}>
            Try again
          </Button>
        }
      />
    );
  }
  return children(agreement.data);
}
