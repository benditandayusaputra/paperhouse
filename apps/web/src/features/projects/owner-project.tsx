"use client";

import { ArrowRight, ExternalLink, FileQuestion, History, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { ProjectStatusBadge } from "@/components/domain/project-body";
import { ProjectCover } from "@/components/domain/project-cover";
import { NeedTypeChip, needAvailability, needMeta } from "@/components/domain/need-card";
import { StatCard } from "@/components/domain/stat-card";
import { BackButton } from "@/components/layout/back-button";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { useT, type T } from "@/i18n/i18n";
import { ApiError, errorCode } from "@/lib/api/errors";
import { formatDate, formatDateRange } from "@/lib/format";
import { ProjectTodo } from "./project-todo";
import { ShareButton } from "./share-button";
import { useOwnerProject, type OwnerProject } from "./queries";

type OwnerNeed = OwnerProject["needs"][number];

export function publicPreviewHref(slug: string) {
  return `/projects/${slug}?preview=1`;
}

function NeedStatus({ status }: { status: OwnerNeed["status"] }) {
  const t = useT();
  if (status === "open") return <Badge status="verified">{t("Open")}</Badge>;
  if (status === "filled") return <Badge status="active">{t("Filled")}</Badge>;
  if (status === "closed") return <Badge status="ended">{t("Closed")}</Badge>;
  return <Badge status="draft" />;
}

function needLink(need: OwnerNeed, t: T) {
  if (need.type === "assistant")
    return { href: `/owner/applicants?need=${need.id}`, label: t("View applicants") };
  if (need.type === "informant") return { href: "/owner/sessions", label: t("Informant sessions") };
  if (need.type === "funds") return { href: "/owner/funding", label: t("Funding") };
  return null;
}

function NeedRow({ need }: { need: OwnerNeed }) {
  const t = useT();
  const link = need.status === "draft" ? null : needLink(need, t);
  const details = [needMeta(need, t), needAvailability(need, t)].filter(Boolean).join(" · ");
  return (
    <li className="flex flex-col items-start gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <NeedTypeChip type={need.type} />
          <NeedStatus status={need.status} />
        </div>
        <span className="font-semibold break-words">{need.title}</span>
        {details && <span className="text-body-sm text-text-muted">{details}</span>}
      </div>
      {link && (
        <Button asChild variant="secondary" size="sm">
          <Link href={link.href} aria-label={`${link.label}: ${need.title}`}>
            {link.label}
            <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
          </Link>
        </Button>
      )}
    </li>
  );
}

export function OwnerProjectDetail() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const project = useOwnerProject(id);

  if (project.isPending) return <PageSkeleton label={t("Loading project")} />;
  if (project.isError) {
    if (project.error instanceof ApiError && project.error.status === 404) {
      return (
        <EmptyState
          icon={FileQuestion}
          title={t("We could not find this project")}
          description={t("It may have been deleted, or it belongs to another owner.")}
          action={
            <Button asChild>
              <Link href="/owner/projects">{t("My projects")}</Link>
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

  const p = project.data;
  const draft = p.status === "draft";
  const place = [p.faculty, p.program].filter(Boolean).join(" · ");
  const period = p.startDate && p.endDate ? formatDateRange(p.startDate, p.endDate) : null;
  return (
    <div className="flex max-w-content flex-col gap-6">
      <BackButton fallback="/owner/projects" />
      {p.coverUrl && (
        <ProjectCover
          title={p.title}
          url={p.coverUrl}
          alt={t("Cover photo of {title}", { title: p.title })}
          className="aspect-[3/1] w-full md:aspect-[4/1]"
        />
      )}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <ProjectStatusBadge status={p.status} />
          {place && <span className="text-body-sm text-text-muted">{place}</span>}
        </div>
        <h1 className="text-h2 break-words md:text-h1">{p.title}</h1>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary" size="sm">
            <Link href={`/owner/projects/${p.id}/edit?step=1`}>
              <Pencil aria-hidden size={16} strokeWidth={1.75} />
              {t("Edit project")}
            </Link>
          </Button>
          {!draft && (
            <>
              <Button asChild variant="secondary" size="sm">
                <Link href={publicPreviewHref(p.slug)}>
                  <ExternalLink aria-hidden size={16} strokeWidth={1.75} />
                  {t("Public preview")}
                </Link>
              </Button>
              <ShareButton url={`/projects/${p.slug}`} title={p.title} />
            </>
          )}
        </div>
      </div>
      {draft && (
        <Alert title={t("This project is a draft")}>
          {t("Publish it to get a public page that students can find and you can share.")}
        </Alert>
      )}
      {!draft && <ProjectTodo project={p} />}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard label={t("Needs")} value={p.needCount} />
        <StatCard label={t("Applicants")} value={p.applicantCount} />
        <StatCard
          label={t("Period")}
          value={period ?? t("Not set")}
          size="md"
          className="col-span-2 sm:col-span-1"
        />
      </div>
      <Card className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-h3">{t("Needs")}</h2>
          <Button asChild variant="tertiary" size="sm">
            <Link href={`/owner/projects/${p.id}/edit?step=2`}>
              <Plus aria-hidden size={16} strokeWidth={1.75} />
              {t("Add a need")}
            </Link>
          </Button>
        </div>
        {p.needs.length === 0 ? (
          <p className="text-body-sm text-text-muted">{t("No needs yet")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {p.needs.map((need) => (
              <NeedRow key={need.id} need={need} />
            ))}
          </ul>
        )}
      </Card>
      {p.abstract && (
        <Card variant="flat" className="flex flex-col gap-3">
          <h2 className="text-h3">{t("Abstract")}</h2>
          <p className="whitespace-pre-line text-text-muted">{p.abstract}</p>
        </Card>
      )}
      {!draft && (
        <Card variant="flat" className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex grow flex-col gap-1">
            <h2 className="text-h3">{t("Work log history")}</h2>
            <p className="text-body-sm text-text-muted">
              {t(
                "See the weekly logs students sent for this project: verified, returned and waiting.",
              )}
            </p>
          </div>
          <Button asChild variant="secondary" className="shrink-0 self-start sm:self-auto">
            <Link href={`/owner/verify?status=verified&project=${p.id}`}>
              <History aria-hidden size={20} strokeWidth={1.75} />
              {t("View work log history")}
            </Link>
          </Button>
        </Card>
      )}
      <p className="text-caption text-text-muted">
        {t("Last updated {date}", { date: formatDate(p.updatedAt) })}
      </p>
    </div>
  );
}
