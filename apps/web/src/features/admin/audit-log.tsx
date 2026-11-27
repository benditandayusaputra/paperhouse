"use client";

import { Download, History, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { controlClasses, Input } from "@/components/ui/input";
import { errorCode } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { formatDate, formatTime, shortHash } from "@/lib/format";
import { useT } from "@/i18n/i18n";
import {
  auditCsvHref,
  useAdminUsers,
  useAuditLog,
  type AuditAction,
  type AuditEvent,
  type AuditQuery,
} from "./queries";
import { DataTable, Pagination, TableLoading } from "./table";

const pageSize = 20;

export const actionLabels: Record<AuditAction, string> = {
  sign_in: "Signed in",
  sign_in_blocked: "Sign-in blocked",
  verified: "Verified",
  returned: "Returned",
  signed: "Signed",
  revoked: "Revoked",
  edited: "Edited",
  approved: "Approved",
  change_requested: "Change requested",
  domain_added: "Domain added",
  domain_removed: "Domain removed",
  account_deletion_requested: "Deletion requested",
  consent_given: "Consent given",
  consent_withdrawn: "Consent withdrawn",
  pledge_simulated: "Pledge simulated",
};

const chipActions: AuditAction[] = ["verified", "returned", "signed", "revoked", "edited"];
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const pill =
  "relative inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-body-sm whitespace-nowrap after:absolute after:-inset-y-1.5 after:inset-x-0 after:content-['']";

function readQuery(search: URLSearchParams): AuditQuery {
  const action = (search.get("action") ?? "")
    .split(",")
    .filter((a): a is AuditAction => a in actionLabels);
  const date = (key: string) => {
    const v = search.get(key) ?? "";
    return datePattern.test(v) ? v : undefined;
  };
  return {
    action,
    actorId: search.get("actorId") || undefined,
    from: date("from"),
    to: date("to"),
    q: search.get("q") || undefined,
    page: Math.max(1, Number(search.get("page")) || 1),
  };
}

function toSearch(query: AuditQuery) {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.action?.length) params.set("action", query.action.join(","));
  if (query.actorId) params.set("actorId", query.actorId);
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  if (query.page && query.page > 1) params.set("page", String(query.page));
  return params.toString();
}

const codePattern = /^(PH-[A-Z]+-\d+)\s+(.*)$/;

function Record({ event }: { event: AuditEvent }) {
  const match = codePattern.exec(event.subjectLabel);
  if (!match) return <span>{event.subjectLabel}</span>;
  return (
    <span className="flex flex-col">
      <span className="font-mono text-mono font-medium text-ink-navy">{match[1]}</span>
      <span className="text-text-muted">{match[2]}</span>
    </span>
  );
}

export function AuditLog() {
  const t = useT();
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const query = readQuery(search);
  const page = query.page ?? 1;
  const log = useAuditLog(query);
  const actors = useAdminUsers("", 1, 100);

  const go = (next: Partial<AuditQuery>) => {
    const merged = { ...query, page: 1, ...next };
    const qs = toSearch(merged);
    router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
  };

  const toggle = (action: AuditAction) => {
    const current = query.action ?? [];
    go({
      action: current.includes(action) ? current.filter((a) => a !== action) : [...current, action],
    });
  };

  const filtered = Boolean(
    query.q || query.action?.length || query.actorId || query.from || query.to,
  );

  let body: ReactNode;
  if (log.isPending) body = <TableLoading label={t("Loading audit events")} />;
  else if (log.isError)
    body = (
      <ErrorState
        title={t("We could not load the audit log")}
        description={t("Check the filters and your connection, then try again.")}
        code={errorCode("AUD", log.error)}
        action={
          <Button variant="secondary" size="sm" onClick={() => log.refetch()}>
            {t("Try again")}
          </Button>
        }
      />
    );
  else if (log.data.data.length === 0)
    body = (
      <EmptyState
        icon={History}
        title={filtered ? t("No events match these filters") : t("No events yet")}
        description={
          filtered
            ? t("Clear a filter to see more events.")
            : t("Events appear here as people verify, sign and revoke.")
        }
        action={
          filtered ? (
            <Button asChild variant="secondary">
              <Link href={pathname}>{t("Clear all")}</Link>
            </Button>
          ) : undefined
        }
      />
    );
  else
    body = (
      <>
        <DataTable
          className="min-w-[860px]"
          caption={t("Audit events")}
          columns={[t("Time"), t("Actor"), t("Action"), t("Record"), t("Hash")]}
          rows={log.data.data.map((e) => ({
            key: e.id,
            cells: [
              <span key="t" className="whitespace-nowrap">
                {formatDate(e.at)} {formatTime(e.at).replace(" WIB", "")}
              </span>,
              e.actorLabel,
              <span key="a" className="font-medium">
                {t(actionLabels[e.action])}
              </span>,
              <Record key="r" event={e} />,
              e.hash ? (
                <span key="h" title={e.hash} className="font-mono text-mono text-text-muted">
                  {shortHash(e.hash)}
                </span>
              ) : (
                <span key="h" className="text-text-muted">
                  <span aria-hidden>-</span>
                  <span className="sr-only">{t("No hash")}</span>
                </span>
              ),
            ],
          }))}
        />
        <Pagination
          page={page}
          pageSize={pageSize}
          total={log.data.meta.total}
          noun={t("events")}
          href={(p) => {
            const qs = toSearch({ ...query, page: p });
            return `${pathname}${qs ? `?${qs}` : ""}`;
          }}
        />
      </>
    );

  return (
    <div className="flex max-w-content flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-h2 md:text-h1">{t("Audit log")}</h1>
          <span className="text-text-muted">
            {t(
              "Every verification event, append only. Hashes let you match events to signed records.",
            )}
          </span>
        </div>
        <Button asChild variant="secondary">
          <a href={auditCsvHref(query)} download>
            <Download aria-hidden size={20} strokeWidth={1.75} />
            {t("Export CSV")}
          </a>
        </Button>
      </div>

      <div className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
        <form
          role="search"
          key={query.q ?? ""}
          onSubmit={(e) => {
            e.preventDefault();
            const value = new FormData(e.currentTarget).get("q");
            go({ q: typeof value === "string" ? value.trim() || undefined : undefined });
          }}
          className="flex items-center gap-2"
        >
          <label htmlFor="audit-search" className="sr-only">
            {t("Search record or hash")}
          </label>
          <Input
            id="audit-search"
            name="q"
            type="search"
            defaultValue={query.q}
            placeholder={t("Search record or hash")}
            className="max-w-md"
          />
          <Button type="submit" variant="secondary" aria-label={t("Search")}>
            <Search aria-hidden size={20} strokeWidth={1.75} />
          </Button>
        </form>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label={t("Actions")} className="flex flex-wrap gap-2">
            {chipActions.map((a) => {
              const on = query.action?.includes(a) ?? false;
              return (
                <button
                  key={a}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(a)}
                  className={cn(
                    pill,
                    on
                      ? "border-paper-blue bg-blue-50 text-paper-blue"
                      : "border-border bg-surface hover:bg-canvas",
                  )}
                >
                  {t(actionLabels[a])}
                </button>
              );
            })}
          </div>
          <label className="flex items-center gap-2 text-body-sm">
            <span className="sr-only">{t("Actor")}</span>
            <select
              value={query.actorId ?? ""}
              onChange={(e) => go({ actorId: e.target.value || undefined })}
              className={cn(controlClasses, "h-11 w-auto md:h-8")}
            >
              <option value="">{t("Actor: anyone")}</option>
              {actors.data?.data.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-body-sm">
            <span className="text-text-muted">{t("From")}</span>
            <Input
              type="date"
              value={query.from ?? ""}
              max={query.to}
              onChange={(e) => go({ from: e.target.value || undefined })}
              className="h-11 w-auto md:h-8"
            />
          </label>
          <label className="flex items-center gap-2 text-body-sm">
            <span className="text-text-muted">{t("to")}</span>
            <Input
              type="date"
              value={query.to ?? ""}
              min={query.from}
              onChange={(e) => go({ to: e.target.value || undefined })}
              className="h-11 w-auto md:h-8"
            />
          </label>
          {filtered && (
            <Button asChild variant="tertiary" size="sm">
              <Link href={pathname}>{t("Clear all")}</Link>
            </Button>
          )}
        </div>
      </div>
      <div aria-live="polite" className="sr-only">
        {log.data && t("{count} events", { count: log.data.meta.total })}
      </div>
      {body}
    </div>
  );
}
