import { FileQuestion, House } from "lucide-react";
import Link from "next/link";
import { StatusPage } from "@/components/domain/status-page";
import { PubBar } from "@/components/layout/pub-bar";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <PubBar />
      <StatusPage
        icon={FileQuestion}
        code="Error 404"
        title="We could not find that page"
        actions={
          <>
            <Button asChild>
              <Link href="/">
                <House aria-hidden size={20} strokeWidth={1.75} />
                Go to home
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/verify">Open the verify page</Link>
            </Button>
          </>
        }
      >
        The link may be old or mistyped. If you were checking a portfolio, open the verify page and
        scan the QR code again.
      </StatusPage>
    </div>
  );
}
