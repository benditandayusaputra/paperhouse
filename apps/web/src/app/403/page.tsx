import Link from "next/link";
import { ErrorState } from "@/components/ui/error-state";

export default function Forbidden() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-content items-center justify-center p-6">
      <ErrorState
        title="You do not have access to this page"
        description="Your account does not have the role this page needs."
        code="APP-403"
        action={
          <Link href="/" className="text-body font-medium text-paper-blue underline">
            Go to the home page
          </Link>
        }
      />
    </main>
  );
}
