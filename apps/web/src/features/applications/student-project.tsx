"use client";

import { FileQuestion, Send } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { ProjectBody, type PublicNeed } from "@/components/domain/project-body";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { ApiError, errorCode } from "@/lib/api/errors";
import { formatDate } from "@/lib/format";
import { ApplySheet } from "./apply-sheet";
import { useStudentProject } from "./queries";
import { ApplicationStatusBadge } from "./status";

export function NeedApplyAction({ need }: { need: PublicNeed }) {
  if (need.type !== "assistant") return null;
  const mine = need.myApplication;
  if (mine?.status && mine.status !== "withdrawn") {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <ApplicationStatusBadge status={mine.status}>
          {mine.status === "submitted" && mine.submittedAt
            ? `Applied ${formatDate(mine.submittedAt)}`
            : undefined}
        </ApplicationStatusBadge>
        <Button asChild variant="secondary">
          <Link href="/student/applications">View application</Link>
        </Button>
      </div>
    );
  }
  if (need.status !== "open") return <Badge status="ended">Filled</Badge>;
  return (
    <div className="flex flex-wrap items-center gap-3">
      {need.matchPercent !== undefined && (
        <Chip variant="match">{need.matchPercent}% skill match</Chip>
      )}
      <Button asChild>
        <Link href={`?apply=${need.id}`} scroll={false} aria-label={`Apply: ${need.title}`}>
          <Send aria-hidden size={20} strokeWidth={1.75} />
          Apply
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

  if (project.isPending) return <PageSkeleton label="Loading project" />;
  if (project.isError) {
    if (project.error instanceof ApiError && project.error.status === 404) {
      return (
        <EmptyState
          icon={FileQuestion}
          title="We could not find this project"
          description="It may be a draft or the link may be wrong."
          action={
            <Button asChild>
              <Link href="/student/explore">Explore needs</Link>
            </Button>
          }
        />
      );
    }
    return (
      <ErrorState
        title="We could not load this project"
        description="Check your connection and try again."
        code={errorCode("PRJ", project.error)}
        action={
          <Button variant="secondary" size="sm" onClick={() => project.refetch()}>
            Try again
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
    <>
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
    </>
  );
}
