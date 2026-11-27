"use client";

import { FileQuestion } from "lucide-react";
import Link from "next/link";
import { StatusPage } from "@/components/domain/status-page";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";

export function PublicNotFound() {
  return (
    <StatusPage
      icon={FileQuestion}
      code="Error 404"
      title="We could not find this link"
      actions={
        <Button asChild variant="secondary">
          <Link href="/verify">Open the verify page</Link>
        </Button>
      }
    >
      Check the link or the QR code, or ask the student for a current one.
    </StatusPage>
  );
}

export function PublicLoadError({ prefix, retry }: { prefix: string; retry: () => void }) {
  return (
    <main id="main" className="mx-auto w-full max-w-2xl px-4 py-16">
      <ErrorState
        title="We could not check this record"
        description="Check your connection and try again."
        code={`${prefix}-500`}
        action={
          <Button variant="secondary" size="sm" onClick={() => retry()}>
            Try again
          </Button>
        }
      />
    </main>
  );
}
