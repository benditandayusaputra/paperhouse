"use client";

import { Handshake, Send, UserRoundX } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/domain/confirm-dialog";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/i18n/i18n";
import { errorCode } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import {
  useMyApplications,
  useWithdraw,
  type ApplicationTab,
  type StudentApplication,
} from "./queries";
import {
  ApplicationStatusBadge,
  ApplicationTimeline,
  DeclineReasonNote,
  applicationStatuses,
  stepState,
  type TimelineItem,
} from "./status";

const tabs: { value: ApplicationTab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "closed", label: "Closed" },
];

export function timelineItems(application: StudentApplication): TimelineItem[] {
  const items: TimelineItem[] = application.timeline.map((step) => ({
    label: step.label,
    at: step.at ? formatDate(step.at) : undefined,
    hint: step.hint,
    state: stepState(step.status),
  }));
  if (application.canWithdraw) items.push({ label: "Decision", state: "upcoming" });
  return items;
}

function ApplicationCard({
  application,
  onWithdraw,
}: {
  application: StudentApplication;
  onWithdraw: () => void;
}) {
  const t = useT();
  const projectHref = `/student/projects/${application.project.slug}`;
  return (
    <Card className="flex flex-col gap-4" role="article" aria-label={application.need.title}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-h3 break-words">{application.need.title}</h2>
          <span className="text-body-sm text-text-muted">
            {application.project.title} · {application.owner.name}
          </span>
        </div>
        <ApplicationStatusBadge status={application.status} />
      </div>
      <ApplicationTimeline items={timelineItems(application)} />
      {application.status === "declined" && application.declineReason && (
        <DeclineReasonNote
          label={t("Reason from {owner}", { owner: application.owner.name })}
          reason={application.declineReason}
        />
      )}
      {application.canWithdraw ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-body-sm text-text-muted">
            {t("You can withdraw until a decision is made.")}
          </span>
          <Button variant="destructive" size="sm" onClick={onWithdraw}>
            <UserRoundX aria-hidden size={16} strokeWidth={1.75} />
            {t("Withdraw")}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {application.status === "accepted" && application.agreementId && (
            <Button asChild size="sm">
              <Link href={`/student/agreements/${application.agreementId}`}>
                <Handshake aria-hidden size={16} strokeWidth={1.75} />
                {t("Review agreement")}
              </Link>
            </Button>
          )}
          <Button asChild variant="secondary" size="sm">
            <Link href={projectHref}>{t("View project")}</Link>
          </Button>
        </div>
      )}
    </Card>
  );
}

function StatusGuide() {
  const t = useT();
  return (
    <Card variant="flat" className="flex flex-col gap-3 self-start">
      <h2 className="text-h3">{t("Status guide")}</h2>
      <dl className="flex flex-col gap-3">
        {Object.entries(applicationStatuses).map(([status, config]) => (
          <div key={status} className="flex items-center gap-3">
            <dt>
              <ApplicationStatusBadge status={status as keyof typeof applicationStatuses} />
            </dt>
            <dd className="text-body-sm text-text-muted">{t(config.guide)}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export function MyApplications() {
  const t = useT();
  const search = useSearchParams();
  const tab = tabs.find((item) => item.value === search.get("tab"))?.value ?? "all";
  const list = useMyApplications(tab);
  const withdraw = useWithdraw();
  const [withdrawing, setWithdrawing] = useState<StudentApplication | null>(null);
  const counts = list.data?.meta.counts;

  const confirmWithdraw = () => {
    if (!withdrawing) return;
    withdraw.mutate(withdrawing.id, { onSuccess: () => setWithdrawing(null) });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 md:text-h1">{t("My applications")}</h1>
        <p className="text-text-muted">{t("Track each application from submitted to decision.")}</p>
      </div>

      <nav aria-label={t("Application tabs")} className="flex gap-1 border-b border-border">
        {tabs.map((item) => (
          <Link
            key={item.value}
            href={
              item.value === "all"
                ? "/student/applications"
                : `/student/applications?tab=${item.value}`
            }
            aria-current={item.value === tab ? "page" : undefined}
            className={cn(
              "-mb-px flex h-11 items-center gap-2 border-b-2 px-3 text-body-sm font-medium",
              item.value === tab
                ? "border-paper-blue text-paper-blue"
                : "border-transparent text-text-muted hover:text-ink-navy",
            )}
          >
            {t(item.label)}
            {counts && (
              <span className="rounded-full bg-canvas px-2 text-caption text-text-muted">
                {counts[item.value] ?? 0}
              </span>
            )}
          </Link>
        ))}
      </nav>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          {list.isPending ? (
            <div
              role="status"
              aria-busy="true"
              aria-label={t("Loading applications")}
              className="flex flex-col gap-4"
            >
              {[0, 1].map((i) => (
                <Skeleton key={i} className="h-56 w-full rounded-card" />
              ))}
            </div>
          ) : list.isError ? (
            <ErrorState
              title={t("We could not load your applications")}
              description={t("Check your connection and try again.")}
              code={errorCode("APP", list.error)}
              action={
                <Button variant="secondary" size="sm" onClick={() => list.refetch()}>
                  {t("Try again")}
                </Button>
              }
            />
          ) : list.data.data.length === 0 ? (
            <EmptyState
              icon={Send}
              title={
                tab === "all"
                  ? t("No applications yet")
                  : tab === "active"
                    ? t("No active applications")
                    : t("No closed applications")
              }
              description={t("Find a need that fits your skills and apply with your profile.")}
              action={
                <Button asChild>
                  <Link href="/student/explore">{t("Explore needs")}</Link>
                </Button>
              }
            />
          ) : (
            list.data.data.map((application) => (
              <ApplicationCard
                key={application.id}
                application={application}
                onWithdraw={() => {
                  withdraw.reset();
                  setWithdrawing(application);
                }}
              />
            ))
          )}
        </div>
        <StatusGuide />
      </div>

      <ConfirmDialog
        open={Boolean(withdrawing)}
        onOpenChange={(open) => !open && setWithdrawing(null)}
        icon={UserRoundX}
        title={t("Withdraw this application?")}
        description={t(
          "{owner} will no longer see it. You can apply again while the need is open.",
          { owner: withdrawing?.owner.name ?? t("The owner") },
        )}
        confirmLabel={t("Withdraw")}
        onConfirm={confirmWithdraw}
        pending={withdraw.isPending}
        error={
          withdraw.isError ? <Alert tone="error">{t(withdraw.error.message)}</Alert> : undefined
        }
      />
    </div>
  );
}
