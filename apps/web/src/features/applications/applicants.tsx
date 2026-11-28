"use client";

import { Bookmark, Check, CircleX, Download, Paperclip, UserCheck, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/domain/confirm-dialog";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useT, type T } from "@/i18n/i18n";
import { errorCode } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { formatDate, formatTime, formatWeeklyHours } from "@/lib/format";
import {
  useApplicant,
  awaitingDecision,
  useApplicants,
  useAwaitingDecisionCounts,
  useBulkDecide,
  useDecide,
  useOwnerAssistantNeeds,
  type ApplicantDetail,
  type ApplicantSummary,
} from "./queries";
import { daysLabel } from "./schema";
import { DeclineDialog } from "./decline-dialog";
import { Sheet } from "./sheet";
import {
  ApplicationStatusBadge,
  ApplicationTimeline,
  DeclineReasonNote,
  type TimelineItem,
} from "./status";

const decidable = awaitingDecision;

function personLine(person: ApplicantSummary["student"], t: T) {
  return [
    person.program,
    person.semester ? t("Semester {semester}", { semester: person.semester }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function ApplicantsTable({
  applicants,
  selected,
  onSelect,
  onOpen,
  openId,
  label,
}: {
  applicants: ApplicantSummary[];
  selected?: Set<string>;
  onSelect?: (ids: string[], on: boolean) => void;
  onOpen: (id: string) => void;
  openId?: string;
  label: string;
}) {
  const t = useT();
  const selectable = applicants.map((a) => a.id);
  const allOn = selectable.length > 0 && selectable.every((id) => selected?.has(id));
  const th = "px-4 py-3 font-medium";
  return (
    <div className="relative overflow-x-auto rounded-card border border-border bg-surface">
      <table aria-label={label} className="w-full min-w-[880px] text-left text-body-sm">
        <thead className="bg-canvas text-text-muted">
          <tr>
            {onSelect && (
              <th scope="col" className="w-12 px-4 py-3">
                <input
                  type="checkbox"
                  aria-label={t("Select all")}
                  checked={allOn}
                  onChange={(e) => onSelect(selectable, e.target.checked)}
                  className="size-4.5 accent-paper-blue"
                />
              </th>
            )}
            <th scope="col" className={th}>
              {t("Name")}
            </th>
            <th scope="col" className={th}>
              {t("Program")}
            </th>
            <th scope="col" className={cn(th, "text-right")}>
              {t("Skill match")}
            </th>
            <th scope="col" className={th}>
              {t("Motivation")}
            </th>
            <th scope="col" className={th}>
              {t("Applied")}
            </th>
            <th scope="col" className={th}>
              {t("Status")}
            </th>
          </tr>
        </thead>
        <tbody>
          {applicants.map((a) => (
            <tr
              key={a.id}
              className={cn(
                "border-t border-border hover:bg-canvas",
                (selected?.has(a.id) || openId === a.id) && "bg-blue-50 hover:bg-blue-50",
              )}
            >
              {onSelect && (
                <td className="px-4 py-2">
                  <label className="flex size-11 items-center justify-center">
                    <input
                      type="checkbox"
                      aria-label={t("Select {name}", { name: a.student.name })}
                      checked={Boolean(selected?.has(a.id))}
                      onChange={(e) => onSelect([a.id], e.target.checked)}
                      className="size-4.5 accent-paper-blue"
                    />
                  </label>
                </td>
              )}
              <td className="px-4 py-2">
                <button
                  type="button"
                  onClick={() => onOpen(a.id)}
                  className="flex min-h-11 cursor-pointer items-center gap-2 text-left font-medium text-ink-navy hover:underline"
                >
                  <Avatar initials={a.student.initials} />
                  {a.student.name}
                </button>
              </td>
              <td className="px-4 py-2">{a.student.program ?? ""}</td>
              <td
                className={cn(
                  "px-4 py-2 text-right font-semibold",
                  a.matchPercent >= 80 && "text-verified",
                )}
              >
                {a.matchPercent}%
              </td>
              <td className="max-w-65 px-4 py-2 text-text-muted">
                <span className="line-clamp-2">{a.motivationExcerpt}</span>
              </td>
              <td className="px-4 py-2 whitespace-nowrap">{formatDate(a.submittedAt)}</td>
              <td className="px-4 py-2">
                <ApplicationStatusBadge status={a.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ApplicantGroups({
  applicants,
  selected,
  onSelect,
  onOpen,
  openId,
}: {
  applicants: ApplicantSummary[];
  selected: Set<string>;
  onSelect: (ids: string[], on: boolean) => void;
  onOpen: (id: string) => void;
  openId?: string;
}) {
  const t = useT();
  const open = applicants.filter((a) => decidable(a.status));
  const handled = applicants.filter((a) => !decidable(a.status));
  const groups = [
    {
      key: "open",
      title: t("Waiting for your decision"),
      hint: t("Select applicants to shortlist or decline them together."),
      empty: t("Every applicant has an answer."),
      list: open,
      selectable: true,
    },
    {
      key: "handled",
      title: t("Already handled"),
      hint: t("Accepted, declined or withdrawn. Open one to see the details."),
      empty: "",
      list: handled,
      selectable: false,
    },
  ];
  return (
    <div className="flex flex-col gap-8">
      {groups.map((g) =>
        g.list.length === 0 && !g.empty ? null : (
          <section
            key={g.key}
            aria-labelledby={`applicants-${g.key}`}
            className="flex flex-col gap-3"
          >
            <div className="flex flex-col gap-1">
              <h2 id={`applicants-${g.key}`} className="flex items-center gap-2 text-h3">
                {g.title}
                <span className="text-body-sm font-normal text-text-muted">({g.list.length})</span>
              </h2>
              {g.list.length > 0 && <p className="text-body-sm text-text-muted">{g.hint}</p>}
            </div>
            {g.list.length === 0 ? (
              <p className="text-body-sm text-text-muted">{g.empty}</p>
            ) : (
              <ApplicantsTable
                label={g.title}
                applicants={g.list}
                selected={g.selectable ? selected : undefined}
                onSelect={g.selectable ? onSelect : undefined}
                onOpen={onOpen}
                openId={openId}
              />
            )}
          </section>
        ),
      )}
    </div>
  );
}

function detailTimeline(a: ApplicantDetail): TimelineItem[] {
  const items: TimelineItem[] = [
    {
      label: "Submitted",
      at: `${formatDate(a.submittedAt)}, ${formatTime(a.submittedAt)}`,
      state: "done",
    },
  ];
  if (a.shortlistedAt)
    items.push({ label: "Shortlisted by you", at: formatDate(a.shortlistedAt), state: "done" });
  if (a.decidedAt && (a.status === "accepted" || a.status === "declined"))
    items.push({
      label: a.status === "accepted" ? "Accepted" : "Declined",
      at: formatDate(a.decidedAt),
      state: a.status === "accepted" ? "ok" : "bad",
    });
  return items;
}

function ApplicantPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useT();
  const detail = useApplicant(id);
  const decide = useDecide(id);
  const [confirming, setConfirming] = useState<"accept" | "decline" | null>(null);
  const a = detail.data;
  const agreementId = decide.data?.agreementId ?? a?.agreementId;
  const name = a?.student.name ?? t("this applicant");

  const confirmDecision = (reason?: string) => {
    if (!confirming) return;
    decide.mutate({ action: confirming, reason }, { onSettled: () => setConfirming(null) });
  };

  const footer =
    a && decidable(a.status) ? (
      <>
        <Button
          variant="destructive"
          disabled={decide.isPending}
          onClick={() => setConfirming("decline")}
        >
          {t("Decline")}
        </Button>
        <div className="grow" />
        {a.status === "submitted" && (
          <Button
            variant="secondary"
            loading={decide.isPending && decide.variables?.action === "shortlist"}
            onClick={() => decide.mutate({ action: "shortlist" })}
          >
            <Bookmark aria-hidden size={20} strokeWidth={1.75} />
            {t("Shortlist")}
          </Button>
        )}
        <Button disabled={decide.isPending} onClick={() => setConfirming("accept")}>
          <UserCheck aria-hidden size={20} strokeWidth={1.75} />
          {t("Accept and draft agreement")}
        </Button>
      </>
    ) : undefined;

  return (
    <Sheet
      open
      onClose={onClose}
      title={a?.student.name ?? t("Applicant")}
      description={a ? personLine(a.student, t) || undefined : undefined}
      leading={a && <Avatar initials={a.student.initials} size="lg" />}
      footer={footer}
    >
      {detail.isPending ? (
        <div
          role="status"
          aria-busy="true"
          aria-label={t("Loading applicant")}
          className="flex flex-col gap-3"
        >
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : detail.isError ? (
        <ErrorState
          title={t("We could not load this applicant")}
          description={t("Check your connection and try again.")}
          code={errorCode("APL", detail.error)}
          action={
            <Button variant="secondary" size="sm" onClick={() => detail.refetch()}>
              {t("Try again")}
            </Button>
          }
        />
      ) : a ? (
        <>
          {agreementId && a.status === "accepted" && (
            <Alert tone="success" title={t("Applicant accepted")}>
              <p>{t("A Research Agreement draft is ready for you to complete.")}</p>
              <Link
                href={`/owner/agreements/${agreementId}`}
                className="font-medium text-paper-blue hover:underline"
              >
                {t("Open agreement draft")}
              </Link>
            </Alert>
          )}
          {decide.isError && (
            <Alert tone="error" title={t("Could not submit")}>
              {t(decide.error.message)}
            </Alert>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <ApplicationStatusBadge status={a.status} />
            <Chip variant="match">{t("{percent}% skill match", { percent: a.matchPercent })}</Chip>
            <span className="text-caption text-text-muted">
              {t("Applied {date}", { date: formatDate(a.submittedAt) })}
            </span>
          </div>
          {a.skillsAgainstNeed.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-caption text-text-muted">{t("Skills against this need")}</span>
              <ul className="flex flex-wrap gap-2">
                {a.skillsAgainstNeed.map((s) => (
                  <li key={s.skill}>
                    {s.matched ? (
                      <Chip variant="selected" icon={Check}>
                        {s.skill}
                      </Chip>
                    ) : (
                      <Chip className="text-text-muted">
                        {t("{skill}, not listed", { skill: s.skill })}
                      </Chip>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-col gap-2">
            <span className="text-caption text-text-muted">{t("Motivation")}</span>
            <p className="text-body-sm whitespace-pre-line">{a.motivation}</p>
          </div>
          <dl className="grid grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-2 text-body-sm">
            <dt className="text-text-muted">{t("Availability")}</dt>
            <dd>
              {t("{hours} from {date}", {
                hours: formatWeeklyHours(a.hoursPerWeek),
                date: formatDate(a.availableFrom),
              })}
            </dd>
            <dt className="text-text-muted">{t("Days")}</dt>
            <dd>{daysLabel(a.preferredDays, t)}</dd>
            <dt className="text-text-muted">{t("Email")}</dt>
            {a.email ? (
              <dd>
                <a href={`mailto:${a.email}`} className="text-paper-blue hover:underline">
                  {a.email}
                </a>
              </dd>
            ) : (
              <dd className="text-text-muted">{t("Shown after you accept")}</dd>
            )}
          </dl>
          {a.cv && (
            <div className="flex items-center gap-3 rounded-control border border-border px-3 py-1">
              <Paperclip aria-hidden size={20} strokeWidth={1.75} className="text-text-muted" />
              <span className="min-w-0 grow truncate text-body-sm">{a.cv.name}</span>
              <Button asChild variant="tertiary" size="sm">
                <a
                  href={`/api/v1/files/${a.cv.id}`}
                  aria-label={t("Download {name}", { name: a.cv.name })}
                >
                  <Download aria-hidden size={16} strokeWidth={1.75} />
                  {t("Download")}
                </a>
              </Button>
            </div>
          )}
          <ApplicationTimeline items={detailTimeline(a)} />
          {a.status === "declined" && a.declineReason && (
            <DeclineReasonNote label={t("Reason you gave")} reason={a.declineReason} />
          )}
        </>
      ) : null}
      <ConfirmDialog
        open={confirming === "accept"}
        onOpenChange={(open) => !open && setConfirming(null)}
        icon={UserCheck}
        tone="primary"
        title={t("Accept {name}?", { name })}
        description={t(
          "{name} is told they are accepted, their email is shown to you and a Research Agreement draft is created. You cannot undo this.",
          { name },
        )}
        confirmLabel={t("Accept and draft agreement")}
        onConfirm={() => confirmDecision()}
        pending={decide.isPending}
      />
      <DeclineDialog
        open={confirming === "decline"}
        onOpenChange={(open) => !open && setConfirming(null)}
        title={t("Decline {name}?", { name })}
        description={t("{name} is told the application was declined. You cannot undo this.", {
          name,
        })}
        onConfirm={confirmDecision}
        pending={decide.isPending}
      />
    </Sheet>
  );
}

export function Applicants() {
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const t = useT();
  const owned = useOwnerAssistantNeeds();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const bulk = useBulkDecide();
  const [confirmBulkDecline, setConfirmBulkDecline] = useState(false);

  const current =
    owned.needs.find((n) => n.need.id === search.get("need")) ??
    owned.needs.find((n) => n.project.applicantCount > 0) ??
    owned.needs[0];
  const needId = current?.need.id;
  const appId = search.get("app") ?? undefined;
  const applicants = useApplicants(current?.need.id);
  const awaiting = useAwaitingDecisionCounts(owned.needs.map((n) => n.need.id));
  const awaitingTotal = [...awaiting.values()].reduce((sum, n) => sum + n, 0);

  const href = (next: { need?: string; app?: string | null }) => {
    const params = new URLSearchParams();
    const need = next.need ?? needId;
    if (need) params.set("need", need);
    const app = next.app === undefined ? appId : next.app;
    if (app) params.set("app", app);
    return `${pathname}?${params.toString()}`;
  };

  const select = (ids: string[], on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });

  const runBulk = (action: "shortlist" | "decline", reason?: string) =>
    bulk.mutate(
      { ids: [...selected], action, reason },
      {
        onSuccess: () => setSelected(new Set()),
        onSettled: () => setConfirmBulkDecline(false),
      },
    );
  const failed = bulk.data?.filter((r) => !r.ok).length ?? 0;

  if (owned.isPending) return <PageSkeleton label={t("Loading applicants")} />;
  if (owned.isError) {
    return (
      <ErrorState
        title={t("We could not load your needs")}
        description={t("Check your connection and try again.")}
        code={errorCode("APL", owned.error)}
        action={
          <Button variant="secondary" size="sm" onClick={owned.refetch}>
            {t("Try again")}
          </Button>
        }
      />
    );
  }

  const projects = [...new Map(owned.needs.map((n) => [n.project.id, n.project])).values()];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        {current && <span className="text-body-sm text-text-muted">{current.project.title}</span>}
        <h1 className="text-h2 md:text-h1">{t("Applicants")}</h1>
      </div>

      {owned.needs.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t("No assistant needs yet")}
          description={t(
            "Publish a project with an assistant need to start receiving applications.",
          )}
          action={
            <Button asChild>
              <Link href="/owner/projects/new">{t("New project")}</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex max-w-xl flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="need-picker" className="text-body-sm font-medium">
                {t("Need")}
              </label>
              {awaitingTotal > 0 && (
                <Badge status="pending">{t("{count} to review", { count: awaitingTotal })}</Badge>
              )}
            </div>
            <select
              id="need-picker"
              value={current?.need.id ?? ""}
              onChange={(e) => {
                setSelected(new Set());
                router.replace(href({ need: e.target.value, app: null }), { scroll: false });
              }}
              className="h-12 w-full rounded-control border border-border bg-surface px-3 text-body md:h-10 md:text-body-sm"
            >
              {projects.map((p) => (
                <optgroup key={p.id} label={p.title}>
                  {owned.needs
                    .filter((n) => n.project.id === p.id)
                    .map((n) => (
                      <option key={n.need.id} value={n.need.id}>
                        {awaiting.get(n.need.id)
                          ? t("{title} ({count} to review)", {
                              title: n.need.title,
                              count: awaiting.get(n.need.id) ?? 0,
                            })
                          : n.need.title}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </div>

          {selected.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-blue-100 bg-blue-50 px-3 py-2">
              <span className="text-body-sm font-medium text-ink-navy" aria-live="polite">
                {t("{count} selected", { count: selected.size })}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  loading={bulk.isPending && bulk.variables?.action === "shortlist"}
                  onClick={() => runBulk("shortlist")}
                >
                  <Bookmark aria-hidden size={16} strokeWidth={1.75} />
                  {t("Shortlist")}
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={bulk.isPending}
                  onClick={() => setConfirmBulkDecline(true)}
                >
                  <CircleX aria-hidden size={16} strokeWidth={1.75} />
                  {t("Decline")}
                </Button>
              </div>
            </div>
          )}
          {(bulk.isError || failed > 0) && (
            <Alert tone="error" title={t("Could not submit")}>
              {bulk.isError
                ? t(bulk.error.message)
                : failed === 1
                  ? t("{count} applicant could not be updated.", { count: failed })
                  : t("{count} applicants could not be updated.", { count: failed })}
            </Alert>
          )}

          {applicants.isPending ? (
            <div
              role="status"
              aria-busy="true"
              aria-label={t("Loading applicants")}
              className="flex flex-col gap-2"
            >
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-14 w-full rounded-card" />
              ))}
            </div>
          ) : applicants.isError ? (
            <ErrorState
              title={t("We could not load applicants")}
              description={t("Check your connection and try again.")}
              code={errorCode("APL", applicants.error)}
              action={
                <Button variant="secondary" size="sm" onClick={() => applicants.refetch()}>
                  {t("Try again")}
                </Button>
              }
            />
          ) : applicants.data.length === 0 ? (
            <EmptyState
              icon={Users}
              title={t("No applicants yet")}
              description={t("Students who apply to this need appear here, sorted by skill match.")}
            />
          ) : (
            <ApplicantGroups
              applicants={applicants.data}
              selected={selected}
              onSelect={select}
              onOpen={(id) => router.replace(href({ app: id }), { scroll: false })}
              openId={appId}
            />
          )}
        </>
      )}

      <DeclineDialog
        open={confirmBulkDecline}
        onOpenChange={setConfirmBulkDecline}
        title={
          selected.size === 1
            ? t("Decline {count} applicant?", { count: selected.size })
            : t("Decline {count} applicants?", { count: selected.size })
        }
        description={t(
          "Each applicant is told the application was declined. You cannot undo this.",
        )}
        onConfirm={(reason) => runBulk("decline", reason)}
        pending={bulk.isPending}
      />

      {appId && (
        <ApplicantPanel
          key={appId}
          id={appId}
          onClose={() => router.replace(href({ app: null }), { scroll: false })}
        />
      )}
    </div>
  );
}
