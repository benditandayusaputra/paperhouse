"use client";

import {
  ChevronRight,
  CircleCheck,
  FilePen,
  FolderOpen,
  Handshake,
  Megaphone,
  PiggyBank,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { ProjectStatusBadge } from "@/components/domain/project-body";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/i18n/i18n";
import { errorCode } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { continueHref } from "./my-projects";
import { useOwnerDashboard, type OwnerDashboard } from "./queries";

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const todoIcons: Record<OwnerDashboard["todo"][number]["kind"], LucideIcon> = {
  verify_logs: CircleCheck,
  review_applicants: UserCheck,
  review_informants: UserCheck,
  agreement: Handshake,
  thank_supporters: PiggyBank,
  continue_draft: FilePen,
};

export function greeting(now: Date) {
  const hour = new Date(now.getTime() + 7 * 60 * 60 * 1000).getUTCHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function weekday(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return weekdays[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

function Kpi({
  label,
  value,
  caption,
  href,
  icon: Icon,
  highlight,
}: {
  label: string;
  value: number;
  caption: string;
  href: string;
  icon: LucideIcon;
  highlight?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex flex-col gap-2 rounded-card bg-surface p-4 shadow-card transition-colors ease-standard hover:bg-blue-50",
        highlight && "ring-2 ring-paper-blue",
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-body-sm text-text-muted">{label}</span>
        <Icon aria-hidden size={20} strokeWidth={1.75} className="text-paper-blue" />
      </span>
      <span className="text-h1 text-ink-navy">{value}</span>
      <span className="text-caption text-text-muted">{caption}</span>
    </Link>
  );
}

function Dashboard({ data }: { data: OwnerDashboard }) {
  const k = data.counters;
  const openProjects = data.projects.filter((p) => p.status === "open").length;
  const t = useT();
  const projectCount = k.openNeedsProjects ?? 0;
  const waitingDays = k.oldestWaitingDays ?? 0;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 md:text-h1">
          {t(greeting(new Date()))}, {data.greetingName}
        </h1>
        <span className="text-text-muted">
          {t(weekday(data.today))}, {formatDate(data.today)} ·{" "}
          {openProjects === 1
            ? t("{count} open project", { count: openProjects })
            : t("{count} open projects", { count: openProjects })}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          label={t("Open needs")}
          value={k.openNeeds}
          caption={
            projectCount === 1
              ? t("Across {count} project", { count: projectCount })
              : t("Across {count} projects", { count: projectCount })
          }
          href="/owner/projects?status=open"
          icon={Megaphone}
        />
        <Kpi
          label={t("Applicants")}
          value={k.applicants}
          caption={t("{assistant} for assistant, {informant} informants", {
            assistant: k.applicantsAssistant ?? 0,
            informant: k.applicantsInformant ?? 0,
          })}
          href="/owner/applicants"
          icon={UserCheck}
        />
        <Kpi
          label={t("Logs to verify")}
          value={k.logsToVerify}
          caption={
            k.oldestWaitingDays === undefined
              ? t("Nothing waiting")
              : waitingDays === 1
                ? t("Oldest waiting {count} day", { count: waitingDays })
                : t("Oldest waiting {count} days", { count: waitingDays })
          }
          href="/owner/verify"
          icon={CircleCheck}
          highlight={k.logsToVerify > 0}
        />
        <Kpi
          label={t("Agreements awaiting")}
          value={k.agreementsAwaiting}
          caption={t("Waiting for the student")}
          href="/owner/agreements"
          icon={Handshake}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="flex flex-col gap-1" aria-labelledby="todo-title" role="region">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 id="todo-title" className="text-h3">
              {t("To do")}
            </h2>
            <span className="text-body-sm text-text-muted">
              {data.todo.length === 1
                ? t("{count} task", { count: data.todo.length })
                : t("{count} tasks", { count: data.todo.length })}
            </span>
          </div>
          {data.todo.length === 0 ? (
            <EmptyState
              icon={CircleCheck}
              title={t("All caught up")}
              description={t("Nothing needs your attention right now.")}
              className="border-0"
            />
          ) : (
            <ul className="flex flex-col">
              {data.todo.map((item) => {
                const Icon = todoIcons[item.kind] ?? CircleCheck;
                return (
                  <li
                    key={`${item.kind}-${item.title}`}
                    className="border-b border-border last:border-b-0"
                  >
                    <Link
                      href={item.link}
                      className="flex min-h-11 items-center gap-4 py-3.5 hover:bg-canvas"
                    >
                      <Icon
                        aria-hidden
                        size={20}
                        strokeWidth={1.75}
                        className="shrink-0 text-paper-blue"
                      />
                      <span className="flex min-w-0 grow flex-col">
                        <span className="text-body-sm font-semibold">{item.title}</span>
                        {item.detail && (
                          <span className="text-caption text-text-muted">{item.detail}</span>
                        )}
                      </span>
                      {item.due && <Badge status="pending">{item.due}</Badge>}
                      {item.simulation && <Chip variant="simulation">{t("Simulation")}</Chip>}
                      <ChevronRight
                        aria-hidden
                        size={20}
                        strokeWidth={1.75}
                        className="shrink-0 text-text-muted"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <section aria-labelledby="projects-title" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id="projects-title" className="text-h3">
              {t("Projects")}
            </h2>
            <Link
              href="/owner/projects"
              className="flex h-11 items-center text-body-sm font-medium text-paper-blue"
            >
              {t("All projects")}
            </Link>
          </div>
          {data.projects.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              title={t("No projects yet")}
              description={t(
                "Post your first project to find assistants, informants and resources.",
              )}
              action={
                <Button asChild>
                  <Link href="/owner/projects/new">
                    <Megaphone aria-hidden size={20} strokeWidth={1.75} />
                    {t("Post a need")}
                  </Link>
                </Button>
              }
            />
          ) : (
            <ul className="flex flex-col gap-3">
              {data.projects.map((p) => (
                <li key={p.id}>
                  <Card variant="flat" padding="sm" className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-3">
                      <ProjectStatusBadge status={p.status} />
                      <span className="text-caption text-text-muted">
                        {t("Edited {date}", { date: formatDate(p.updatedAt) })}
                      </span>
                    </div>
                    <span className="text-body-sm font-semibold text-ink-navy">{p.title}</span>
                    {p.status === "draft" ? (
                      <Link
                        href={continueHref(p)}
                        className="text-body-sm font-medium text-paper-blue"
                      >
                        {t("Continue posting")}
                      </Link>
                    ) : (
                      <span className="text-body-sm text-text-muted">
                        {p.needCount === 1
                          ? t("{count} need", { count: p.needCount })
                          : t("{count} needs", { count: p.needCount })}{" "}
                        ·{" "}
                        {p.applicantCount === 1
                          ? t("{count} applicant", { count: p.applicantCount })
                          : t("{count} applicants", { count: p.applicantCount })}
                      </span>
                    )}
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

export function OwnerHome() {
  const dashboard = useOwnerDashboard();
  const t = useT();
  if (dashboard.isPending) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={t("Loading your home")}
        className="flex flex-col gap-6"
      >
        <Skeleton className="h-10 w-80" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 rounded-card" />
          ))}
        </div>
        <Skeleton className="h-64 w-full rounded-card" />
      </div>
    );
  }
  if (dashboard.isError) {
    return (
      <ErrorState
        title={t("We could not load your home")}
        description={t("Check your connection and try again.")}
        code={errorCode("OWN", dashboard.error)}
        action={
          <Button variant="secondary" size="sm" onClick={() => dashboard.refetch()}>
            {t("Try again")}
          </Button>
        }
      />
    );
  }
  return <Dashboard data={dashboard.data} />;
}
