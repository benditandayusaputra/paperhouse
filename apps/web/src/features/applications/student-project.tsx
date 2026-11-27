"use client";

import { ChevronLeft, FileQuestion, Send } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { ProjectBody, type PublicNeed } from "@/components/domain/project-body";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { useT } from "@/i18n/i18n";
import { ApiError, errorCode } from "@/lib/api/errors";
import { formatDate } from "@/lib/format";
import { ApplySheet } from "./apply-sheet";
import { useStudentProject } from "./queries";
import { ApplicationStatusBadge } from "./status";

export function NeedApplyAction({ need }: { need: PublicNeed }) {
  const t = useT();
  if (need.type !== "assistant") return null;
  const mine = need.myApplication;
  if (mine?.status && mine.status !== "withdrawn") {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <ApplicationStatusBadge status={mine.status}>
          {mine.status === "submitted" && mine.submittedAt
            ? t("Applied {date}", { date: formatDate(mine.submittedAt) })
            : undefined}
        </ApplicationStatusBadge>
        <Button asChild variant="secondary">
          <Link href="/student/applications">{t("View application")}</Link>
        </Button>
      </div>
    );
  }
  if (need.status !== "open") return <Badge status="ended">{t("Filled")}</Badge>;
  return (
    <div className="flex flex-wrap items-center gap-3">
      {need.matchPercent !== undefined && (
        <Chip variant="match">{t("{percent}% skill match", { percent: need.matchPercent })}</Chip>
      )}
      <Button asChild>
        <Link
          href={`?apply=${need.id}`}
          replace
          scroll={false}
          aria-label={t("Apply: {title}", { title: need.title })}
        >
          <Send aria-hidden size={20} strokeWidth={1.75} />
          {t("Apply")}
        </Link>
      </Button>
    </div>
  );
}

export function StudentProject() {
  const { slug } = useParams<{ slug: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const project = useStudentProject(slug);
  const t = useT();

  if (project.isPending) return <PageSkeleton label={t("Loading project")} />;
  if (project.isError) {
    if (project.error instanceof ApiError && project.error.status === 404) {
      return (
        <EmptyState
          icon={FileQuestion}
          title={t("We could not find this project")}
          description={t("It may be a draft or the link may be wrong.")}
          action={
            <Button asChild>
              <Link href="/student/explore">{t("Explore needs")}</Link>
            </Button>
          }
        />
      );
    }
    return (
      <ErrorState
        title={t("We could not load this project")}
        description={t("Check your connection and try again.")}
        code={errorCode("PRJ", project.error)}
        action={
          <Button variant="secondary" size="sm" onClick={() => project.refetch()}>
            {t("Try again")}
          </Button>
        }
      />
    );
  }

  const data = project.data;
  const applying = data.needs.find(
    (n) => n.id === search.get("apply") && n.type === "assistant" && n.status === "open",
  );
  const mode = data.needs.some((n) => n.myApplication && n.myApplication.status !== "withdrawn")
    ? "applied"
    : "student";

  return (
    <div className="flex flex-col gap-4">
      <Button
        variant="tertiary"
        size="sm"
        className="self-start"
        onClick={() =>
          window.history.length > 1 ? router.back() : router.push("/student/explore")
        }
      >
        <ChevronLeft aria-hidden size={16} strokeWidth={1.75} />
        {t("Back")}
      </Button>
      <ProjectBody
        project={data}
        mode={mode}
        needAction={(need) => <NeedApplyAction need={need} />}
      />
      {applying && (
        <ApplySheet
          key={applying.id}
          need={applying}
          project={data}
          onClose={() => router.replace(pathname, { scroll: false })}
        />
      )}
    </div>
  );
}
