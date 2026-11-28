"use client";

import {
  ArrowRight,
  CircleCheck,
  FilePen,
  MessageSquareWarning,
  NotebookPen,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useAgreements } from "@/features/agreements/queries";
import { awaitingDecision, useNeedApplicantLists } from "@/features/applications/queries";
import { useVerifyQueue } from "@/features/logbook/queries";
import { useT, type T } from "@/i18n/i18n";
import { errorCode } from "@/lib/api/errors";
import { formatDate } from "@/lib/format";
import type { OwnerProject } from "./queries";

export type TodoKind =
  "review_application" | "complete_agreement" | "revise_agreement" | "review_log";

export type TodoItem = { id: string; kind: TodoKind; text: string; href: string };

const kinds: Record<TodoKind, { icon: LucideIcon; action: string }> = {
  review_application: { icon: UserRound, action: "Review application" },
  complete_agreement: { icon: FilePen, action: "Complete agreement" },
  revise_agreement: { icon: MessageSquareWarning, action: "Revise agreement" },
  review_log: { icon: NotebookPen, action: "Review log" },
};

const order: TodoKind[] = [
  "revise_agreement",
  "complete_agreement",
  "review_application",
  "review_log",
];

export function sortTodos(items: TodoItem[]) {
  return [...items].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

function useProjectTodos(project: OwnerProject, t: T) {
  const needs = project.needs.filter((n) => n.type === "assistant" && n.status !== "draft");
  const applicantLists = useNeedApplicantLists(needs.map((n) => n.id));
  const agreements = useAgreements("owner");
  const queue = useVerifyQueue();

  const items: TodoItem[] = [];
  needs.forEach((need, i) => {
    (applicantLists[i]?.data ?? [])
      .filter((a) => awaitingDecision(a.status))
      .forEach((a) =>
        items.push({
          id: `app-${a.id}`,
          kind: "review_application",
          text: t("{name} applied for {need} and waits for your decision", {
            name: a.student.name,
            need: need.title,
          }),
          href: `/owner/applicants?need=${need.id}&app=${a.id}`,
        }),
      );
  });
  (agreements.data ?? [])
    .filter((g) => g.project.id === project.id)
    .forEach((g) => {
      if (g.status === "draft")
        items.push({
          id: `agr-${g.id}`,
          kind: "complete_agreement",
          text: t("{name} was accepted and waits for you to complete the Research Agreement", {
            name: g.student.name,
          }),
          href: `/owner/agreements/${g.id}`,
        });
      if (g.status === "change_requested")
        items.push({
          id: `agr-${g.id}`,
          kind: "revise_agreement",
          text: t("{name} requested a change to the Research Agreement", { name: g.student.name }),
          href: `/owner/agreements/${g.id}`,
        });
    });
  (queue.data?.data ?? [])
    .filter((q) => q.project.id === project.id)
    .forEach((q) =>
      items.push({
        id: `log-${q.entry.id}`,
        kind: "review_log",
        text: t("{name} logged week {week} on {date}", {
          name: q.student.name,
          week: q.entry.weekNo,
          date: formatDate(q.entry.current.workDate),
        }),
        href: "/owner/verify",
      }),
    );

  const sources = [...applicantLists, agreements, queue];
  return {
    items: sortTodos(items),
    isPending: sources.some((s) => s.isPending),
    error: sources.find((s) => s.isError)?.error,
    refetch: () => sources.forEach((s) => s.refetch()),
  };
}

export function ProjectTodo({ project }: { project: OwnerProject }) {
  const t = useT();
  const todos = useProjectTodos(project, t);

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-h3">{t("To do")}</h2>
        {!todos.isPending && todos.items.length > 0 && (
          <span className="text-body-sm text-text-muted">({todos.items.length})</span>
        )}
      </div>
      {todos.isPending ? (
        <div
          role="status"
          aria-busy="true"
          aria-label={t("Loading to do")}
          className="flex flex-col gap-2"
        >
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : todos.error ? (
        <ErrorState
          title={t("We could not load your to do list")}
          description={t("Check your connection and try again.")}
          code={errorCode("TDO", todos.error)}
          action={
            <Button variant="secondary" size="sm" onClick={todos.refetch}>
              {t("Try again")}
            </Button>
          }
        />
      ) : todos.items.length === 0 ? (
        <p className="flex items-center gap-2 text-body-sm text-text-muted">
          <CircleCheck aria-hidden size={20} strokeWidth={1.75} className="text-verified" />
          {t("Nothing to do right now. New applications, agreements and logs show up here.")}
        </p>
      ) : (
        <ul className="flex flex-col">
          {todos.items.map((item) => {
            const { icon: Icon, action } = kinds[item.kind];
            return (
              <li
                key={item.id}
                className="flex flex-col gap-3 border-b border-border py-3 last:border-b-0 sm:flex-row sm:items-center"
              >
                <span className="flex min-w-0 grow items-start gap-3">
                  <Icon
                    aria-hidden
                    size={20}
                    strokeWidth={1.75}
                    className="mt-0.5 shrink-0 text-paper-blue"
                  />
                  <span className="text-body-sm break-words">{item.text}</span>
                </span>
                <Button
                  asChild
                  variant="secondary"
                  size="sm"
                  className="shrink-0 self-start sm:self-auto"
                >
                  <Link href={item.href}>
                    {t(action)}
                    <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
                  </Link>
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
