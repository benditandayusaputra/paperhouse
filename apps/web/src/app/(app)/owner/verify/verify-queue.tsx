"use client";

import { CircleCheck, Inbox, Keyboard, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { MockDataLabel, PrototypeLink } from "@/components/domain/prototype";
import { QueueEntryCard } from "@/components/domain/queue-entry-card";
import { recordSurface } from "@/components/domain/record-card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  bulkFailureText,
  useBulkVerify,
  useReturnEntry,
  useVerifyEntry,
  useVerifyQueue,
  verifyOnPageHide,
  type QueueItem,
} from "@/features/logbook/queries";
import { returnNoteSchema } from "@/features/logbook/schema";
import { useT } from "@/i18n/i18n";
import { errorCode } from "@/lib/api/errors";
import { cn } from "@/lib/cn";

const undoMs = 6000;

function Kbd({ children }: { children: string }) {
  return (
    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-control border border-border bg-surface px-1.5 font-mono text-caption text-text">
      {children}
    </kbd>
  );
}

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

type Pending = { item: QueueItem; timer: ReturnType<typeof setTimeout> };

export function VerifyQueue() {
  const t = useT();
  const queue = useVerifyQueue();
  const { mutateAsync: verifyAsync } = useVerifyEntry();
  const returnEntry = useReturnEntry();
  const bulk = useBulkVerify();
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [bulkReport, setBulkReport] = useState<{ verified: number; failures: string[] }>();
  const [hidden, setHidden] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [returningId, setReturningId] = useState<string | null>(null);
  const [returnError, setReturnError] = useState<string>();
  const [verifyError, setVerifyError] = useState<{ week: number; name: string; reason: string }>();
  const [toast, setToast] = useState<Pending | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  const cards = useRef(new Map<string, HTMLElement>());

  const items = (queue.data?.data ?? []).filter((item) => !hidden.includes(item.entry.id));
  const selected = items.find((item) => item.entry.id === selectedId) ?? items[0];
  const meta = queue.data?.meta;
  const checkedItems = items.filter((item) => checked.has(item.entry.id));

  const toggleChecked = (id: string, on: boolean) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const commit = useCallback(async () => {
    const pending = pendingRef.current;
    if (!pending) return;
    pendingRef.current = null;
    clearTimeout(pending.timer);
    setToast(null);
    const { entry, student } = pending.item;
    await verifyAsync(entry.id).catch((error: Error) => {
      setHidden((ids) => ids.filter((id) => id !== entry.id));
      setVerifyError({ week: entry.weekNo, name: student.name, reason: error.message });
    });
  }, [verifyAsync]);

  useEffect(() => () => void commit(), [commit]);

  useEffect(() => {
    const onPageHide = () => {
      const pending = pendingRef.current;
      if (!pending) return;
      pendingRef.current = null;
      clearTimeout(pending.timer);
      verifyOnPageHide(pending.item.entry.id);
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, []);

  const startVerify = useCallback(
    (item: QueueItem) => {
      void commit();
      setVerifyError(undefined);
      setHidden((ids) => [...ids, item.entry.id]);
      setReturningId(null);
      const pending = { item, timer: setTimeout(() => void commit(), undoMs) };
      pendingRef.current = pending;
      setToast(pending);
    },
    [commit],
  );

  const undo = () => {
    const pending = pendingRef.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingRef.current = null;
    setToast(null);
    setHidden((ids) => ids.filter((id) => id !== pending.item.entry.id));
    setSelectedId(pending.item.entry.id);
  };

  const verifySelected = async () => {
    await commit();
    setBulkReport(undefined);
    const byId = new Map(checkedItems.map((item) => [item.entry.id, item]));
    bulk.mutate([...byId.keys()], {
      onSuccess: (results) => {
        setChecked(new Set());
        setBulkReport({
          verified: results.filter((r) => r.ok).length,
          failures: results
            .filter((r) => !r.ok)
            .map((r) => bulkFailureText(byId.get(r.id)!, r.errorCode, t)),
        });
      },
    });
  };

  const submitReturn = async (item: QueueItem, note: string) => {
    const parsed = returnNoteSchema(item.student.name.split(" ")[0], t).safeParse(note);
    if (!parsed.success) {
      setReturnError(parsed.error.issues[0].message);
      return;
    }
    setReturnError(undefined);
    try {
      await returnEntry.mutateAsync({ entryId: item.entry.id, note: parsed.data });
      setReturningId(null);
    } catch (error) {
      setReturnError(error instanceof Error ? t(error.message) : t("Could not return. Try again."));
    }
  };

  const move = (step: number) => {
    if (!items.length) return;
    const index = Math.max(
      0,
      items.findIndex((i) => i.entry.id === selected?.entry.id),
    );
    const next = items[Math.min(items.length - 1, Math.max(0, index + step))];
    setSelectedId(next.entry.id);
    const card = cards.current.get(next.entry.id);
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "nearest" });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target) || !selected)
        return;
      const key = event.key.toLowerCase();
      if (key === "j") move(1);
      else if (key === "k") move(-1);
      else if (key === "v") startVerify(selected);
      else if (key === "r") setReturningId(selected.entry.id);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move, selected, startVerify]);

  const counts = [
    { label: "Pending", value: meta ? items.length : undefined, current: true },
    { label: "Verified", value: meta?.verified },
    { label: "Returned", value: meta?.returned },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <MockDataLabel className="self-start" />
          <h1 className="text-h1">{t("Verify logs")}</h1>
          <p className="text-text-muted">
            {t("Verified entries are signed and can appear on the student's portfolio.")}
          </p>
        </div>
        <p className="hidden flex-wrap items-center gap-2 text-body-sm text-text-muted md:flex">
          <Keyboard aria-hidden size={20} strokeWidth={1.75} />
          <Kbd>V</Kbd>
          {t("verify")}
          <Kbd>R</Kbd>
          {t("return")}
          <Kbd>J</Kbd>
          <Kbd>K</Kbd>
          {t("next and previous")}
        </p>
      </div>

      <div className="flex gap-1 border-b border-border" aria-label={t("Queue counts")}>
        {counts.map(({ label, value, current }) => (
          <span
            key={label}
            aria-current={current ? "page" : undefined}
            className={cn(
              "-mb-px flex h-11 items-center gap-2 border-b-2 px-3 text-body-sm font-medium",
              current ? "border-paper-blue text-paper-blue" : "border-transparent text-text-muted",
            )}
          >
            {t(label)}
            {value !== undefined && (
              <span className="rounded-full bg-canvas px-2 text-caption tabular-nums">{value}</span>
            )}
          </span>
        ))}
      </div>

      <div aria-live="polite" className="empty:hidden">
        {toast && (
          <div
            role="status"
            className="flex w-fit flex-wrap items-center gap-x-4 gap-y-1 rounded-card bg-nav px-4 py-2 text-body-sm text-on-nav shadow-modal"
          >
            <CircleCheck aria-hidden size={20} strokeWidth={1.75} className="text-on-nav" />
            <span>
              {t("Week {week} verified and signed for {name}", {
                week: toast.item.entry.weekNo,
                name: toast.item.student.name,
              })}
            </span>
            <Button
              variant="tertiary"
              size="sm"
              onClick={undo}
              className="text-on-nav hover:bg-on-nav/10"
            >
              {t("Undo")}
            </Button>
            <PrototypeLink
              persona="student"
              href="/student/portfolio"
              onBeforeNavigate={commit}
              className="text-blue-100"
            >
              {t("Prototype: continue as student")}
            </PrototypeLink>
          </div>
        )}
      </div>

      {checkedItems.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-blue-100 bg-blue-50 px-3 py-2">
          <span className="text-body-sm font-medium text-ink-navy">
            {t("{count} selected", { count: checkedItems.length })}
          </span>
          <div className="flex gap-2">
            <Button variant="tertiary" size="sm" onClick={() => setChecked(new Set())}>
              {t("Clear")}
            </Button>
            <Button size="sm" loading={bulk.isPending} onClick={verifySelected}>
              <CircleCheck aria-hidden size={16} strokeWidth={1.75} />
              {t("Verify selected")}
            </Button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="flex flex-col gap-2 empty:hidden">
        {bulkReport && bulkReport.verified > 0 && (
          <Alert tone="success">
            {bulkReport.verified === 1
              ? t("{count} entry verified and signed.", { count: bulkReport.verified })
              : t("{count} entries verified and signed.", { count: bulkReport.verified })}
          </Alert>
        )}
        {bulkReport && bulkReport.failures.length > 0 && (
          <Alert tone="error" title={t("Some entries were not verified")}>
            <ul className="flex flex-col gap-1">
              {bulkReport.failures.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </Alert>
        )}
        {bulk.isError && (
          <Alert tone="error" title={t("Nothing was verified")}>
            {t(bulk.error.message)}
          </Alert>
        )}
      </div>

      {verifyError && (
        <Alert tone="error" title={t("Not verified")}>
          {t("Week {week} for {name} was not verified.", {
            week: verifyError.week,
            name: verifyError.name,
          })}{" "}
          {t(verifyError.reason)}
        </Alert>
      )}

      {queue.isPending ? (
        <div
          role="status"
          aria-busy="true"
          aria-label={t("Loading queue")}
          className="flex flex-col gap-4"
        >
          {[0, 1].map((i) => (
            <div key={i} className={cn(recordSurface, "flex flex-col gap-3 p-6")}>
              <div className="flex items-center gap-3">
                <Skeleton className="size-8 rounded-full" />
                <Skeleton className="w-2/5" />
              </div>
              <Skeleton />
              <Skeleton className="w-4/5" />
            </div>
          ))}
        </div>
      ) : queue.isError ? (
        <Alert
          tone="error"
          title={t("We could not load the queue")}
          action={
            <Button variant="secondary" size="sm" onClick={() => queue.refetch()}>
              <RefreshCw aria-hidden size={16} strokeWidth={1.75} />
              {t("Try again")}
            </Button>
          }
        >
          {t("Nothing was verified or returned. Check your connection and try again.")}{" "}
          <span className="font-mono text-mono">{errorCode("VER", queue.error)}</span>
        </Alert>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={t("All caught up")}
          description={t(
            "No entries are waiting. New logs usually arrive on Fridays. We will notify you.",
          )}
          action={
            <Button asChild variant="secondary">
              <Link href="/owner">{t("Back to home")}</Link>
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {items.map((item) => (
            <QueueEntryCard
              key={item.entry.id}
              ref={(node) => {
                if (node) cards.current.set(item.entry.id, node);
                else cards.current.delete(item.entry.id);
              }}
              item={item}
              selected={item.entry.id === selected?.entry.id}
              returning={returningId === item.entry.id}
              returnError={returningId === item.entry.id ? returnError : undefined}
              busy={returnEntry.isPending}
              onSelect={() => setSelectedId(item.entry.id)}
              onVerify={() => startVerify(item)}
              onStartReturn={() => {
                setReturnError(undefined);
                setReturningId(item.entry.id);
              }}
              onCancelReturn={() => setReturningId(null)}
              onReturn={(note) => submitReturn(item, note)}
              checked={checked.has(item.entry.id)}
              onCheckedChange={(on) => toggleChecked(item.entry.id, on)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
