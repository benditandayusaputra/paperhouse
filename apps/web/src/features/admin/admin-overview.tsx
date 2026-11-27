"use client";

import { ArrowRight, Globe, History, ShieldOff, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { StatCard } from "@/components/domain/stat-card";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/i18n/i18n";
import { errorCode } from "@/lib/api/errors";
import { formatDate, formatTime } from "@/lib/format";
import { actionLabels } from "./audit-log";
import { useAdminUsers, useAuditLog, useBlockedSignins, useDomains } from "./queries";

function Panel({
  title,
  href,
  linkLabel,
  children,
}: {
  title: string;
  href: string;
  linkLabel: string;
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-card bg-surface p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-h3">{title}</h2>
        <Link
          href={href}
          className="flex min-h-11 items-center gap-1.5 text-body-sm font-medium text-paper-blue hover:underline"
        >
          {linkLabel}
          <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
        </Link>
      </div>
      {children}
    </section>
  );
}

export function AdminOverview() {
  const t = useT();
  const domains = useDomains();
  const blocked = useBlockedSignins();
  const users = useAdminUsers("", 1, 100);
  const audit = useAuditLog({ page: 1 });
  const queries = [domains, blocked, users, audit];
  const failed = queries.find((q) => q.isError);
  const loading = queries.some((q) => q.isPending);

  if (failed) {
    return (
      <ErrorState
        title={t("We could not load the overview")}
        description={t("Check your connection and try again.")}
        code={errorCode("ADM", failed.error)}
        action={
          <Button variant="secondary" size="sm" onClick={() => queries.forEach((q) => q.refetch())}>
            {t("Try again")}
          </Button>
        }
      />
    );
  }

  const domainList = domains.data ?? [];
  const blockedList = blocked.data ?? [];
  const userList = users.data?.data ?? [];
  const deletion = userList.filter((u) => u.deletionRequested).length;
  const events = (audit.data?.data ?? []).slice(0, 6);

  return (
    <div className="flex max-w-content flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 md:text-h1">{t("Overview")}</h1>
        <span className="text-text-muted">
          {t("Who can sign in, who uses PaperHouse, and what changed lately.")}
        </span>
      </div>
      {loading ? (
        <div
          role="status"
          aria-busy="true"
          aria-label={t("Loading")}
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full rounded-card" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label={t("Campus domains")} value={domainList.length} />
          <StatCard label={t("Users")} value={users.data?.meta.total ?? 0} />
          <StatCard
            label={t("Blocked sign-ins, 7 days")}
            value={blockedList.reduce((sum, b) => sum + b.attempts, 0)}
          />
          <StatCard label={t("Deletion requests")} value={deletion} />
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={t("Campus domains")} href="/admin/domains" linkLabel={t("Manage domains")}>
          {domainList.length === 0 ? (
            <p className="flex items-center gap-2 text-body-sm text-text-muted">
              <Globe aria-hidden size={16} strokeWidth={1.75} />
              {t("No campus domains yet")}
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {domainList.map((d) => (
                <li key={d.domain} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 truncate font-mono text-mono">{d.domain}</span>
                  <span className="flex shrink-0 items-center gap-1.5 text-body-sm text-text-muted">
                    <Users aria-hidden size={16} strokeWidth={1.75} />
                    {d.userCount}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {blockedList.length > 0 && (
            <p className="flex min-w-0 items-center gap-2 break-all text-body-sm text-text-muted">
              <ShieldOff aria-hidden size={16} strokeWidth={1.75} />
              {t("Most blocked: {domain} ({count})", {
                domain: blockedList[0].domain,
                count: blockedList[0].attempts,
              })}
            </p>
          )}
        </Panel>
        <Panel title={t("Recent activity")} href="/admin/audit" linkLabel={t("Open audit log")}>
          {events.length === 0 ? (
            <p className="flex items-center gap-2 text-body-sm text-text-muted">
              <History aria-hidden size={16} strokeWidth={1.75} />
              {t("No events yet")}
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {events.map((e) => (
                <li key={e.id} className="flex flex-col gap-0.5 py-2 text-body-sm">
                  <span>
                    <span className="font-medium">{e.actorLabel}</span>{" "}
                    <span className="text-text-muted">{t(actionLabels[e.action])}</span>
                  </span>
                  <span className="truncate text-caption text-text-muted">
                    {e.subjectLabel} · {formatDate(e.at)} {formatTime(e.at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
