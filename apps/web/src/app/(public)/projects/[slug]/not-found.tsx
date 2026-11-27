import { FileQuestion, House } from "lucide-react";
import Link from "next/link";
import { StatusPage } from "@/components/domain/status-page";
import { Button } from "@/components/ui/button";

export default function ProjectNotFound() {
  return (
    <StatusPage
      icon={FileQuestion}
      code="Error 404"
      title="This project is not available"
      actions={
        <Button asChild>
          <Link href="/">
            <House aria-hidden size={20} strokeWidth={1.75} />
            Go to home
          </Link>
        </Button>
      }
    >
      The link may be wrong, or the project is no longer public.
    </StatusPage>
  );
}
