"use client";

import { ArrowRight, Clock, Handshake, NotebookPen, RotateCcw, Share2 } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { CreditRoleChip } from "@/components/domain/credit-role-chip";
import { NeedCard } from "@/components/domain/need-card";
import { recordSurface } from "@/components/domain/record-card";
import { Stat } from "@/components/domain/stat-card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useAgreements } from "@/features/agreements/queries";
import { ApplicationStatusBadge } from "@/features/applications/status";
import { useMyApplications } from "@/features/applications/queries";
import { useExplore } from "@/features/explore/queries";
import { useEntries } from "@/features/logbook/queries";
import { todayInJakarta } from "@/features/logbook/schema";
import { useMe } from "@/features/me/queries";
import { usePortfolio } from "@/features/portfolio/queries";
import { greeting } from "@/features/projects/owner-home";
import { errorCode } from "@/lib/api/errors";
import type { Schemas } from "@/lib/api/types";
import { formatDate, formatDateRange, formatHours } from "@/lib/format";

type Agreement = Schemas["AgreementSummary"];

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function addDays(date: string, days: number) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function weekdayOf(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function weekWindow(startDate: string, weekNo: number) {
  const start = addDays(startDate, (weekNo - 1) * 7);
  const end = addDays(start, 6);
  const due = addDays(start, (5 - weekdayOf(start) + 7) % 7);
  return { start, end, due };
}

function Section({
  id,
  title,
  aside,
  children,
}: {
  id: string;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 rounded-card bg-surface p-6 shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="text-h3">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Progress({
  value,
  label,
  tone = "blue",
}: {
  value: number;
  label: string;
  tone?: "blue" | "green";
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-2 overflow-hidden rounded-full bg-draft-bg"
    >
      <div
        className={tone === "green" ? "h-full bg-verified" : "h-full bg-paper-blue"}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function ThisWeek({ agreement }: { agreement: Agreement }) {
  const entries = useEntries(agreement.id);
  const weekNo = agreement.weekNo ?? 1;
  const weekCount = agreement.weekCount ?? weekNo;
  const meta = entries.data?.meta;
  const list = entries.data?.data ?? [];
  const current = list.find((e) => e.weekNo === weekNo);
  const returned = list.find((e) => e.status === "returned");
  const window = meta?.startDate ? weekWindow(meta.startDate, weekNo) : null;
  const logbookHref = `/student/logbook?agreement=${agreement.id}`;

  return (
    <Section
      id="this-week"
      title="This week"
      aside={
        window && (!current || current.status === "draft") ? (
          <Badge status="pending" icon={Clock}>
            Log due {weekdays[weekdayOf(window.due)]}, {formatDate(window.due)}
          </Badge>
        ) : undefined
      }
    >
      {entries.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : entries.isError ? (
        <ErrorState
          title="We could not load your logbook"
          description="Check your connection and try again."
          code={errorCode("HOM", entries.error)}
          action={
            <Button variant="secondary" size="sm" onClick={() => entries.refetch()}>
              Try again
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Stat label="Agreed" value={formatHours(meta?.agreedMinutesPerWeek ?? 0)} />
            <Stat label="Logged" value={formatHours(current?.current.minutes ?? 0)} />
            <Stat
              label="Week"
              value={window ? formatDateRange(window.start, window.end) : `${weekNo}`}
              className="col-span-2 sm:col-span-1"
            />
          </div>
          {current && (
            <div className={`${recordSurface} flex flex-col gap-2 p-4`}>
              <div className="flex items-center justify-between gap-2 pr-4">
                <span className="text-body-sm font-semibold">
                  Week {current.weekNo} · {current.current.description.split("\n")[0]}
                </span>
                <Badge status={current.status} />
              </div>
              {current.status === "pending" && current.current.submittedAt && (
                <span className="text-body-sm text-text-muted">
                  Submitted {formatDate(current.current.submittedAt)}. Waiting for{" "}
                  {agreement.owner.name} to verify.
                </span>
              )}
            </div>
          )}
          {returned && (
            <Alert
              tone="error"
              icon={RotateCcw}
              title={`Week ${returned.weekNo} was returned`}
              action={
                <Button asChild variant="secondary" size="sm">
                  <Link href={`${logbookHref}&entry=${returned.id}`}>Resubmit</Link>
                </Button>
              }
            >
              {returned.current.returnNote ? `“${returned.current.returnNote}”` : null}
            </Alert>
          )}
          <span className="sr-only">
            Week {weekNo} of {weekCount}
          </span>
        </>
      )}
    </Section>
  );
}

function ActiveAgreement({ agreement }: { agreement: Agreement }) {
  const version = agreement.activeVersion;
  const weekNo = agreement.weekNo ?? 1;
  const weekCount = agreement.weekCount ?? weekNo;
  return (
    <Section
      id="active-agreement"
      title="Active agreement"
      aside={
        <Badge status="active" icon={Handshake}>
          Active{agreement.activeVersionNo ? ` · v${agreement.activeVersionNo}` : ""}
        </Badge>
      }
    >
      <span className="text-body-sm font-semibold text-ink-navy">{agreement.project.title}</span>
      {version && (
        <div className="flex flex-wrap gap-2">
          {version.roles.map((r) => (
            <CreditRoleChip key={r.role} role={r.role} degree={r.degree} />
          ))}
        </div>
      )}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap justify-between gap-2 text-body-sm">
          <span className="text-text-muted">
            {version
              ? `${version.hoursPerWeek} h/week · ${formatDateRange(version.startDate, version.endDate)}`
              : agreement.needTitle}
          </span>
          <span className="font-semibold">
            Week {weekNo} of {weekCount}
          </span>
        </div>
        <Progress value={weekNo / Math.max(weekCount, 1)} label="Agreement progress" />
      </div>
      <Link
        href={`/student/agreements/${agreement.id}`}
        className="flex min-h-11 items-center gap-1.5 self-start text-body-sm font-medium text-paper-blue hover:underline"
      >
        Open agreement
        <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
      </Link>
    </Section>
  );
}

function Recommended() {
  const explore = useExplore({
    q: "",
    types: ["assistant"],
    skill: "",
    faculty: "",
    sort: "match",
    page: 1,
  });
  const cards = (explore.data?.data ?? []).filter((c) => !c.myApplication).slice(0, 2);
  return (
    <section aria-labelledby="recommended" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="recommended" className="text-h3">
          Recommended for your skills
        </h2>
        <Link
          href="/student/explore"
          className="flex min-h-11 items-center text-body-sm font-medium text-paper-blue hover:underline"
        >
          Explore all
        </Link>
      </div>
      {explore.isPending ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-40 w-full rounded-card" />
          <Skeleton className="h-40 w-full rounded-card" />
        </div>
      ) : explore.isError ? (
        <ErrorState
          title="We could not load recommendations"
          description="Check your connection and try again."
          code={errorCode("HOM", explore.error)}
          action={
            <Button variant="secondary" size="sm" onClick={() => explore.refetch()}>
              Try again
            </Button>
          }
        />
      ) : cards.length === 0 ? (
        <p className="text-body-sm text-text-muted">
          No new roles match your skills right now. Add skills on your profile to see more.
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {cards.map((c) => (
            <NeedCard
              key={c.need.id}
              need={c.need}
              project={c.project}
              owner={c.owner}
              matchPercent={c.matchPercent}
              href={`/student/projects/${c.project.slug}?need=${c.need.id}`}
              headingLevel="h3"
            />
          ))}
        </div>
      )}
    </section>
  );
}

function PortfolioSummary() {
  const portfolio = usePortfolio();
  const data = portfolio.data;
  const verified = data?.entries.filter((e) => e.status === "verified") ?? [];
  const minutes = verified.reduce((sum, e) => sum + e.minutes, 0);
  const signed = data?.signatureStatus === "up_to_date" || data?.signatureStatus === "needs_resign";
  return (
    <Section
      id="portfolio-summary"
      title="Portfolio"
      aside={
        data && (
          <Badge status={signed ? "verified" : "draft"}>{signed ? "Signed" : "Not signed"}</Badge>
        )
      }
    >
      {portfolio.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : portfolio.isError ? (
        <ErrorState
          title="We could not load your portfolio"
          description="Check your connection and try again."
          code={errorCode("HOM", portfolio.error)}
          action={
            <Button variant="secondary" size="sm" onClick={() => portfolio.refetch()}>
              Try again
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4">
            <Stat label="Verified entries" value={verified.length} reverse />
            <Stat label="Verified hours" value={formatHours(minutes)} reverse />
          </div>
          <p className="text-body-sm text-text-muted">
            Only verified entries appear on your public portfolio.
          </p>
          <Button asChild variant="secondary" className="w-full">
            <Link href="/student/portfolio">
              <Share2 aria-hidden size={20} strokeWidth={1.75} />
              Manage and share
            </Link>
          </Button>
        </>
      )}
    </Section>
  );
}

function ApplicationsSummary() {
  const applications = useMyApplications("all");
  const items = (applications.data?.data ?? []).slice(0, 3);
  return (
    <Section
      id="applications-summary"
      title="Applications"
      aside={
        <Link
          href="/student/applications"
          className="flex min-h-11 items-center text-body-sm font-medium text-paper-blue hover:underline"
        >
          View all
        </Link>
      }
    >
      {applications.isPending ? (
        <Skeleton className="h-20 w-full" />
      ) : applications.isError ? (
        <ErrorState
          title="We could not load your applications"
          description="Check your connection and try again."
          code={errorCode("HOM", applications.error)}
          action={
            <Button variant="secondary" size="sm" onClick={() => applications.refetch()}>
              Try again
            </Button>
          }
        />
      ) : items.length === 0 ? (
        <p className="text-body-sm text-text-muted">You have not applied yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-body-sm font-medium">{a.need.title}</span>
                <span className="truncate text-caption text-text-muted">{a.project.title}</span>
              </span>
              <ApplicationStatusBadge status={a.status} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function StudentHome() {
  const me = useMe();
  const agreements = useAgreements("student");
  const active = agreements.data?.find((a) => a.status === "active");
  const today = todayInJakarta();
  const firstName = me.data?.name.split(" ")[0] ?? "";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-h2 md:text-h1">
            {greeting(new Date())}
            {firstName && `, ${firstName}`}
          </h1>
          <span className="text-text-muted">
            {weekdays[weekdayOf(today)]}, {formatDate(today)}
            {active?.weekNo && active.weekCount
              ? ` · Week ${active.weekNo} of ${active.weekCount}`
              : ""}
          </span>
        </div>
        {active && (
          <Button asChild>
            <Link href={`/student/logbook?agreement=${active.id}`}>
              <NotebookPen aria-hidden size={20} strokeWidth={1.75} />
              Log this week
            </Link>
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-6">
          {agreements.isPending ? (
            <Skeleton className="h-48 w-full rounded-card" />
          ) : agreements.isError ? (
            <ErrorState
              title="We could not load your agreements"
              description="Check your connection and try again."
              code={errorCode("HOM", agreements.error)}
              action={
                <Button variant="secondary" size="sm" onClick={() => agreements.refetch()}>
                  Try again
                </Button>
              }
            />
          ) : active ? (
            <>
              <ThisWeek agreement={active} />
              <ActiveAgreement agreement={active} />
            </>
          ) : (
            <Card>
              <EmptyState
                icon={Handshake}
                title="No active agreement yet"
                description="When an owner accepts your application and you approve the agreement, your weekly log starts here."
                action={
                  <Button asChild>
                    <Link href="/student/explore">Explore needs</Link>
                  </Button>
                }
              />
            </Card>
          )}
          <Recommended />
        </div>
        <aside className="flex flex-col gap-6">
          <PortfolioSummary />
          <ApplicationsSummary />
        </aside>
      </div>
    </div>
  );
}
