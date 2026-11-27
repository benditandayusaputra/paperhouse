"use client";

import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";

export function PublicNotFound() {
  return (
    <main id="main" className="mx-auto w-full max-w-2xl px-4 py-16">
      <EmptyState
        icon={FileQuestion}
        title="We could not find this link"
        description="Check the link or the QR code, or ask the student for a current one."
      />
    </main>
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
