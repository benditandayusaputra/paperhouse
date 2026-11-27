"use client";

import {
  CalendarX,
  CircleCheck,
  Download,
  Eye,
  FolderOpen,
  Lock,
  MapPin,
  Pencil,
  Plus,
  PowerOff,
  ShieldCheck,
  UserRoundX,
  Users,
  Video,
} from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { controlClasses } from "@/components/ui/input";
import { DataTable, TableLoading } from "@/features/admin/table";
import { useConfig } from "@/features/me/queries";
import { useOwnerProject, useOwnerProjects, type OwnerProject } from "@/features/projects/queries";
import { useT, type T } from "@/i18n/i18n";
import { ApiError, errorCode } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { CopyButton } from "./copy-button";
import { dateTime, sessionTime } from "./format";
import {
  consentsCsvHref,
  useConsents,
  useSaveSession,
  useSessions,
  type ConsentRecord,
  type ConsentStatus,
} from "./queries";
import { withStatus, type InformantSession } from "./schema";
import { SessionForm } from "./session-form";

const pill =
  "relative inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-body-sm whitespace-nowrap after:absolute after:-inset-y-1.5 after:inset-x-0 after:content-['']";

const filters: { value?: ConsentStatus; label: string }[] = [
  { label: "All" },
  { value: "consented", label: "Consented" },
  { value: "withdrawn", label: "Withdrawn" },
];

function failure(t: T, error: unknown) {
  return error instanceof ApiError ? t(error.message) : t("Something went wrong. Try again.");
}

function retry(t: T, refetch: () => unknown) {
  return (
    <Button variant="secondary" size="sm" onClick={() => refetch()}>
      {t("Try again")}
    </Button>
  );
}

export function InformantSessions() {
  const t = useT();
  const config = useConfig();
  const projects = useOwnerProjects();
  const [picked, setPicked] = useState<string>();

  if (config.isPending || projects.isPending) return <PageSkeleton label="Loading sessions" />;
  if (config.isSuccess && !config.data.features.consent)
    return (
      <EmptyState
        icon={PowerOff}
        title={t("Informant sessions are turned off")}
        description={t("This feature is turned off.")}
      />
    );
  if (projects.isError)
    return (
      <ErrorState
        title={t("We could not load your projects")}
        description={t("Check your connection and try again.")}
        code={errorCode("SES", projects.error)}
        action={retry(t, projects.refetch)}
      />
    );

  const list = projects.data.data;
  const projectId = picked ?? list[0]?.id;

  return (
    <div className="flex max-w-content flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Badge status="finalDay" className="self-start" />
        <h1 className="text-h2 md:text-h1">{t("Informant sessions")}</h1>
      </div>
      {list.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title={t("No projects yet")}
          description={t("Create a project with an informant need to plan sessions.")}
          action={
            <Button asChild>
              <Link href="/owner/projects/new">{t("New project")}</Link>
            </Button>
          }
        />
      ) : (
        <>
          <label className="flex max-w-md flex-col gap-1.5">
            <span className="text-body-sm font-medium">{t("Project")}</span>
            <select
              value={projectId}
              onChange={(e) => setPicked(e.target.value)}
              className={cn(controlClasses, "h-12 md:h-10")}
            >
              {list.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>
          {projectId && <ProjectSessions key={projectId} projectId={projectId} />}
        </>
      )}
    </div>
  );
}

function ProjectSessions({ projectId }: { projectId: string }) {
  const t = useT();
  const project = useOwnerProject(projectId);

  if (project.isPending) return <TableLoading label={t("Loading sessions")} />;
  if (project.isError)
    return (
      <ErrorState
        title={t("We could not load this project")}
        description={t("Check your connection and try again.")}
        code={errorCode("SES", project.error)}
        action={retry(t, project.refetch)}
      />
    );

  const needs = project.data.needs.filter((n) => n.type === "informant");
  if (needs.length === 0)
    return (
      <EmptyState
        icon={Users}
        title={t("This project has no informant need")}
        description={t("Add an informant need to the project, then plan sessions for it.")}
        action={
          <Button asChild variant="secondary">
            <Link href={`/owner/projects/${projectId}/edit?step=2`}>{t("Add a need")}</Link>
          </Button>
        }
      />
    );

  return <SessionsPanel project={project.data} needs={needs} />;
}

function SessionsPanel({
  project,
  needs,
}: {
  project: OwnerProject;
  needs: OwnerProject["needs"];
}) {
  const t = useT();
  const sessions = useSessions(project.id);
  const save = useSaveSession(project.id);
  const [editing, setEditing] = useState<InformantSession | "new" | null>(null);
  const consented = needs.reduce((sum, n) => sum + (n.informantConsented ?? 0), 0);
  const target = needs.reduce((sum, n) => sum + (n.informantTarget ?? 0), 0);

  let body: ReactNode;
  if (sessions.isPending) body = <TableLoading label={t("Loading sessions")} />;
  else if (sessions.isError)
    body = (
      <ErrorState
        title={t("We could not load the sessions")}
        description={t("Check your connection and try again.")}
        code={errorCode("SES", sessions.error)}
        action={retry(t, sessions.refetch)}
      />
    );
  else if (sessions.data.length === 0)
    body = (
      <EmptyState
        icon={CalendarX}
        title={t("No sessions yet")}
        description={t("Plan a session, write the consent text, then open it and share the link.")}
      />
    );
  else
    body = (
      <DataTable
        className="min-w-[960px]"
        caption={t("Sessions")}
        columns={[
          t("Topic"),
          t("Date"),
          t("Place or link"),
          { label: t("Slots"), align: "right" },
          t("Status"),
          { label: t("Actions"), hidden: true },
        ]}
        rows={sessions.data.map((s) => ({
          key: s.id,
          selected: editing !== "new" && editing?.id === s.id,
          cells: [
            <span key="t" className="font-medium text-ink-navy">
              {s.topic}
            </span>,
            sessionTime(t, s.startsAt, s.endsAt),
            <span key="p" className="flex items-start gap-2">
              {s.isOnline ? (
                <Video
                  aria-hidden
                  size={16}
                  strokeWidth={1.75}
                  className="mt-0.5 shrink-0 text-text-muted"
                />
              ) : (
                <MapPin
                  aria-hidden
                  size={16}
                  strokeWidth={1.75}
                  className="mt-0.5 shrink-0 text-text-muted"
                />
              )}
              {s.isOnline ? t("Online, link sent after consent") : s.place}
            </span>,
            t("{count} of {slots}", { count: s.consentedCount, slots: s.slots }),
            <SessionBadge key="s" status={s.status} />,
            <div key="a" className="flex flex-wrap justify-end gap-2">
              <Button variant="tertiary" size="sm" onClick={() => setEditing(s)}>
                <Pencil aria-hidden size={16} strokeWidth={1.75} />
                {t("Edit")}
              </Button>
              {s.status === "open" && (
                <>
                  <Button asChild variant="secondary" size="sm">
                    <Link href={`/consent/${s.slug}`} target="_blank">
                      <Eye aria-hidden size={16} strokeWidth={1.75} />
                      {t("Consent page")}
                    </Link>
                  </Button>
                  {s.consentUrl && <CopyButton value={s.consentUrl} label={t("Copy link")} />}
                </>
              )}
              <Button
                variant="secondary"
                size="sm"
                loading={save.isPending && save.variables?.sessionId === s.id}
                onClick={() =>
                  save.mutate({
                    sessionId: s.id,
                    body: withStatus(s, s.status === "open" ? "closed" : "open"),
                  })
                }
              >
                {s.status === "open" ? (
                  <Lock aria-hidden size={16} strokeWidth={1.75} />
                ) : (
                  <CircleCheck aria-hidden size={16} strokeWidth={1.75} />
                )}
                {s.status === "open" ? t("Close") : t("Open")}
              </Button>
            </div>,
          ],
        }))}
      />
    );

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <span className="text-text-muted">
          {t("{count} of {target} informants consented", { count: consented, target })}
        </span>
        <Button onClick={() => setEditing("new")}>
          <Plus aria-hidden size={20} strokeWidth={1.75} />
          {t("New session")}
        </Button>
      </div>
      <Alert tone="info" icon={ShieldCheck}>
        {t(
          "Informants see time, place and your contact only after they agree on the consent page. Records use codes, not names.",
        )}
      </Alert>
      {editing && (
        <SessionForm
          key={editing === "new" ? "new" : editing.id}
          projectId={project.id}
          needs={needs.map((n) => ({ id: n.id, title: n.title }))}
          session={editing === "new" ? undefined : editing}
          onDone={() => setEditing(null)}
        />
      )}
      <section aria-labelledby="sessions" className="flex flex-col gap-3">
        <h2 id="sessions" className="text-h3">
          {t("Sessions")}
        </h2>
        <div aria-live="polite">
          {save.isError && !editing && <Alert tone="error">{failure(t, save.error)}</Alert>}
        </div>
        {body}
      </section>
      <ConsentRecords projectId={project.id} />
    </>
  );
}

function SessionBadge({ status }: { status: InformantSession["status"] }) {
  const t = useT();
  if (status === "open")
    return (
      <Badge status="active" icon={CircleCheck}>
        {t("Open")}
      </Badge>
    );
  if (status === "closed")
    return (
      <Badge status="ended" icon={Lock}>
        {t("Closed")}
      </Badge>
    );
  return <Badge status="draft" />;
}

function ConsentBadge({ status }: { status: ConsentStatus }) {
  const t = useT();
  return status === "withdrawn" ? (
    <Badge status="returned" icon={UserRoundX}>
      {t("Withdrawn")}
    </Badge>
  ) : (
    <Badge status="verified" icon={ShieldCheck}>
      {t("Consented")}
    </Badge>
  );
}

function ConsentRecords({ projectId }: { projectId: string }) {
  const t = useT();
  const [status, setStatus] = useState<ConsentStatus>();
  const records = useConsents(projectId, status);

  let body: ReactNode;
  if (records.isPending) body = <TableLoading label={t("Loading consent records")} />;
  else if (records.isError)
    body = (
      <ErrorState
        title={t("We could not load the consent records")}
        description={t("Check your connection and try again.")}
        code={errorCode("SES", records.error)}
        action={retry(t, records.refetch)}
      />
    );
  else if (records.data.length === 0)
    body = (
      <EmptyState
        icon={ShieldCheck}
        title={status ? t("No records with this status") : t("No consent records yet")}
        description={t("Records appear here when informants agree on the consent page.")}
      />
    );
  else
    body = (
      <DataTable
        className="min-w-[760px]"
        caption={t("Consent records")}
        columns={[
          t("Informant"),
          t("Session"),
          t("Agreed at"),
          t("Status"),
          t("Withdrawn on"),
          t("Delete by"),
        ]}
        rows={records.data.map((r: ConsentRecord) => ({
          key: r.code,
          cells: [
            <span key="c" className="font-mono text-mono font-medium text-ink-navy">
              {r.code}
            </span>,
            r.sessionTopic,
            <span key="a" className="font-mono text-mono">
              {dateTime(r.agreedAt)}
            </span>,
            <ConsentBadge key="s" status={r.status} />,
            r.withdrawnAt ? formatDate(r.withdrawnAt) : "",
            r.deleteBy ? formatDate(r.deleteBy) : "",
          ],
        }))}
      />
    );

  return (
    <section aria-labelledby="records" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="records" className="text-h3">
          {t("Consent records")}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label={t("Filter by status")} className="flex flex-wrap gap-2">
            {filters.map((f) => (
              <button
                key={f.label}
                type="button"
                aria-pressed={status === f.value}
                onClick={() => setStatus(f.value)}
                className={cn(
                  pill,
                  status === f.value
                    ? "border-paper-blue bg-blue-50 text-paper-blue"
                    : "border-border bg-surface hover:bg-canvas",
                )}
              >
                {t(f.label)}
              </button>
            ))}
          </div>
          <Button asChild variant="secondary" size="sm">
            <a href={consentsCsvHref(projectId, status)} download>
              <Download aria-hidden size={16} strokeWidth={1.75} />
              {t("Export CSV")}
            </a>
          </Button>
        </div>
      </div>
      {body}
    </section>
  );
}
