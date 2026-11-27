"use client";

import { FileQuestion } from "lucide-react";
import Link from "next/link";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { StatusPage } from "@/components/domain/status-page";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { useT } from "@/i18n/i18n";

export function PublicNotFound() {
  const t = useT();
  return (
    <StatusPage
      icon={FileQuestion}
      code={t("Error 404")}
      title={t("We could not find this link")}
      actions={
        <Button asChild variant="secondary">
          <Link href="/verify">{t("Open the verify page")}</Link>
        </Button>
      }
    >
      {t("Check the link or the QR code, or ask the student for a current one.")}
    </StatusPage>
  );
}

export function PublicLoadError({ prefix, retry }: { prefix: string; retry: () => void }) {
  const t = useT();
  return (
    <main id="main" className="mx-auto w-full max-w-2xl px-4 py-16">
      <ErrorState
        title={t("We could not check this record")}
        description={t("Check your connection and try again.")}
        code={`${prefix}-500`}
        action={
          <Button variant="secondary" size="sm" onClick={() => retry()}>
            {t("Try again")}
          </Button>
        }
      />
    </main>
  );
}

export function PublicSkeleton({
  label,
  className,
}: {
  label: "Loading portfolio" | "Checking the record";
  className: string;
}) {
  const t = useT();
  return (
    <main className={className}>
      <PageSkeleton label={t(label)} />
    </main>
  );
}
