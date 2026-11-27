import { FileQuestion } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function ProjectNotFound() {
  return (
    <main id="main" className="mx-auto w-full max-w-content px-4 py-16 md:px-6">
      <EmptyState
        icon={FileQuestion}
        title="This project is not available"
        description="The link may be wrong, or the project is no longer public."
        action={
          <Button asChild variant="secondary">
            <Link href="/">Go to the home page</Link>
          </Button>
        }
      />
    </main>
  );
}
