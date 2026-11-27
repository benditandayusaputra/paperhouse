import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { ApiError, errorCode } from "@/lib/api/errors";

export function PublicLoadError({
  error,
  onRetry,
  prefix,
}: {
  error: unknown;
  onRetry: () => void;
  prefix: string;
}) {
  if (error instanceof ApiError && error.status === 404) {
    return (
      <EmptyState
        icon={FileQuestion}
        title="We could not find this link"
        description="Check the link or the QR code, or ask the student for a current one."
      />
    );
  }
  return (
    <ErrorState
      title="We could not check this record"
      description="Check your connection and try again."
      code={errorCode(prefix, error)}
      action={
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      }
    />
  );
}
