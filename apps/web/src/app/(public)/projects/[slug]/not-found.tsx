"use client";

import { FileQuestion, House } from "lucide-react";
import Link from "next/link";
import { StatusPage } from "@/components/domain/status-page";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/i18n";

export default function ProjectNotFound() {
  const t = useT();
  return (
    <StatusPage
      icon={FileQuestion}
      code={t("Error 404")}
      title={t("This project is not available")}
      actions={
        <Button asChild>
          <Link href="/">
            <House aria-hidden size={20} strokeWidth={1.75} />
            {t("Go to home")}
          </Link>
        </Button>
      }
    >
      {t("The link may be wrong, or the project is no longer public.")}
    </StatusPage>
  );
}
