"use client";

import {
  Handshake,
  MessageSquareText,
  NotebookPen,
  Pencil,
  Plus,
  RefreshCw,
  Send,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { roleLabel } from "@/components/domain/credit";
import { EvidencePicker, FileRow } from "@/components/domain/evidence-picker";
import { HoursStepper } from "@/components/domain/hours-stepper";
import { MockDataLabel, PrototypeLink } from "@/components/domain/prototype";
import { RecordCard, recordSurface } from "@/components/domain/record-card";
import { StatCard } from "@/components/domain/stat-card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FieldError } from "@/components/ui/field";
import { controlClasses, Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAgreements } from "@/features/agreements/queries";
import {
  uploadEvidence,
  useCreateEntry,
  useEntries,
  useEntriesFor,
  useEntry,
  useSubmitEntry,
  useUpdateEntry,
  type Entry,
} from "@/features/logbook/queries";
import {
  entrySchema,
  toEntryInput,
  todayInJakarta,
  type EntryValues,
} from "@/features/logbook/schema";
import { defaultWorkDate, weekTodos, type WeekTodo } from "@/features/logbook/todo";
import { useT, type T } from "@/i18n/i18n";
import { ApiError, errorCode } from "@/lib/api/errors";
import type { Schemas } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate, formatDateRange, formatHours, formatWeeklyHours } from "@/lib/format";
import { applyServerErrors, zodResolver } from "@/lib/forms";

function failureText(t: T, error: unknown) {
  return error instanceof ApiError ? t(error.message) : t("Check your connection and try again.");
}

type AgreementSummary = Schemas["AgreementSummary"];
type Totals = Schemas["LogbookTotals"];
type EntryVersion = Schemas["EntryVersion"];

function LoadingLogbook() {
  const t = useT();
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={t("Loading logbook")}
      className="flex flex-col gap-3"
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4"
          >
            <Skeleton className="w-3/5" />
            <Skeleton className="h-8 w-2/5" />
          </div>
        ))}
      </div>
      {["w-3/4", "w-3/5", "w-2/3"].map((width) => (
        <div key={width} className={cn(recordSurface, "flex flex-col gap-2 px-5 py-4")}>
          <Skeleton className="w-1/3" />
          <Skeleton className={width} />
        </div>
      ))}
    </div>
  );
}

function NotActive({ agreementId }: { agreementId: string }) {
  const t = useT();
  return (
    <Alert
      tone="warning"
      title={t("Agreement not active yet")}
      action={
        <Button asChild variant="secondary" size="sm">
          <Link href={`/student/agreements/${agreementId}`}>{t("Open agreement")}</Link>
        </Button>
      }
    >
      {t("You can log work after both sides approve the agreement.")}
    </Alert>
  );
}

function LogbookError({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  return (
    <Alert
      tone="error"
      title={t("We could not load your logbook")}
      action={
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw aria-hidden size={16} strokeWidth={1.75} />
          {t("Try again")}
        </Button>
      }
    >
      {t("Your entries are safe. Drafts are kept on this device until you are back online.")}
    </Alert>
  );
}

function AgreementPicker({
  list,
  current,
  todoCounts,
}: {
  list: AgreementSummary[];
  current: AgreementSummary;
  todoCounts: Map<string, number>;
}) {
  const t = useT();
  const router = useRouter();
  const total = [...todoCounts.values()].reduce((sum, n) => sum + n, 0);
  return (
    <div className="flex max-w-xl flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="agreement-picker" className="text-body-sm font-medium">
          {t("Agreement")}
        </label>
        {total > 0 && <Badge status="pending">{t("{count} to do", { count: total })}</Badge>}
      </div>
      <select
        id="agreement-picker"
        value={current.id}
        onChange={(e) =>
          router.replace(`/student/logbook?agreement=${e.target.value}`, { scroll: false })
        }
        className={cn(controlClasses, "h-12 md:h-10")}
      >
        {list.map((a) => {
          const count = todoCounts.get(a.id) ?? 0;
          return (
            <option key={a.id} value={a.id}>
              {count > 0
                ? t("{title} ({count} to do)", { title: a.project.title, count })
                : a.project.title}
            </option>
          );
        })}
      </select>
    </div>
  );
}

function WeekTodoList({
  agreement,
  todos,
  onLogWeek,
}: {
  agreement: AgreementSummary;
  todos: WeekTodo[];
  onLogWeek: (todo: WeekTodo) => void;
}) {
  const t = useT();
  const text = (todo: WeekTodo) => {
    const vars = {
      week: todo.weekNo,
      range: formatDateRange(todo.weekStart, todo.weekEnd),
      date: formatDate(todo.dueDate),
      owner: agreement.owner.name,
    };
    if (todo.kind === "missing")
      return t("Week {week} ({range}) has no log yet. Due {date}.", vars);
    if (todo.kind === "returned")
      return t("Week {week} was returned. Fix it and send it again.", vars);
    return t("Week {week} is still a draft. Submit it so {owner} can verify it.", vars);
  };
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-h3">{t("To do")}</h2>
        <span className="text-body-sm text-text-muted">({todos.length})</span>
      </div>
      <ul className="flex flex-col">
        {todos.map((todo) => (
          <li
            key={`${todo.kind}-${todo.weekNo}`}
            className="flex flex-col gap-3 border-b border-border py-3 last:border-b-0 sm:flex-row sm:items-center"
          >
            <span className="flex min-w-0 grow items-start gap-3">
              <NotebookPen
                aria-hidden
                size={20}
                strokeWidth={1.75}
                className={cn(
                  "mt-0.5 shrink-0",
                  todo.kind === "returned" ? "text-returned" : "text-paper-blue",
                )}
              />
              <span className="text-body-sm break-words">{text(todo)}</span>
            </span>
            {todo.entryId ? (
              <Button
                asChild
                variant="secondary"
                size="sm"
                className="shrink-0 self-start sm:self-auto"
              >
                <Link href={`/student/logbook?agreement=${agreement.id}&entry=${todo.entryId}`}>
                  {t("Open week {week}", { week: todo.weekNo })}
                </Link>
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                className="shrink-0 self-start sm:self-auto"
                onClick={() => onLogWeek(todo)}
              >
                <Plus aria-hidden size={16} strokeWidth={1.75} />
                {t("Log week {week}", { week: todo.weekNo })}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function Logbook() {
  const t = useT();
  const params = useSearchParams();
  const agreements = useAgreements("student");
  const list = agreements.data ?? [];
  const agreement =
    list.find((a) => a.id === params.get("agreement")) ??
    list.find((a) => a.status === "active") ??
    list[0];
  const entries = useEntries(agreement?.id);
  const active = list.filter((a) => a.status === "active");
  const allEntries = useEntriesFor(active.map((a) => a.id));
  const today = todayInJakarta();
  const todoCounts = new Map(
    active.map((a, i) => {
      const result = allEntries[i]?.data;
      return [a.id, result ? weekTodos(result.data, result.meta, today).length : 0];
    }),
  );
  const [composing, setComposing] = useState(false);
  const [draftDate, setDraftDate] = useState<string>();

  const startEntry = (workDate?: string) => {
    setDraftDate(workDate);
    setComposing(true);
    requestAnimationFrame(() => {
      const form = document.getElementById("new");
      form?.scrollIntoView({ block: "start" });
      form?.querySelector<HTMLElement>("input, select, textarea")?.focus({ preventScroll: true });
    });
  };

  const header = (subtitle?: string, action?: ReactNode) => (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <MockDataLabel className="self-start" />
          <h1 className="text-h1">{t("Logbook")}</h1>
          {subtitle && <p className="text-text-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
      {agreement && list.length > 1 && (
        <AgreementPicker list={list} current={agreement} todoCounts={todoCounts} />
      )}
    </>
  );

  if (agreements.isPending || (agreement && entries.isPending)) {
    return (
      <div className="flex flex-col gap-6">
        {header()}
        <LoadingLogbook />
      </div>
    );
  }
  if (
    agreement &&
    entries.error instanceof ApiError &&
    entries.error.code === "agreement_not_active"
  ) {
    return (
      <div className="flex flex-col gap-6">
        {header(agreement.project.title)}
        <NotActive agreementId={agreement.id} />
      </div>
    );
  }
  if (agreements.isError || entries.isError) {
    return (
      <div className="flex flex-col gap-6">
        {header()}
        <LogbookError
          onRetry={() => (agreements.isError ? agreements.refetch() : entries.refetch())}
        />
        <p className="text-caption text-text-muted">
          {t("Error code")}{" "}
          <span className="font-mono text-mono">
            {errorCode("LOG", agreements.error ?? entries.error)}
          </span>
        </p>
      </div>
    );
  }
  if (!agreement || !entries.data) {
    return (
      <div className="flex flex-col gap-6">
        {header()}
        <EmptyState
          icon={Handshake}
          title={t("No agreement yet")}
          description={t(
            "You can log work once you and a project owner approve a Research Agreement.",
          )}
          action={
            <Button asChild variant="secondary">
              <Link href="/student/applications">{t("View my applications")}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const { data, meta } = entries.data;
  const canLog = agreement.status === "active";
  const subtitle = t("{project} · {hours} agreed", {
    project: agreement.project.title,
    hours: formatWeeklyHours(meta.agreedMinutesPerWeek / 60),
  });
  const newButton = canLog ? (
    <Button onClick={() => startEntry()}>
      <Plus aria-hidden size={20} strokeWidth={1.75} />
      {t("New entry")}
    </Button>
  ) : null;
  const todos = canLog ? weekTodos(data, meta, today) : [];

  return (
    <div className="flex flex-col gap-6">
      {header(subtitle, newButton)}
      {!canLog && agreement.status !== "ended" && <NotActive agreementId={agreement.id} />}
      {todos.length > 0 && (
        <WeekTodoList
          agreement={agreement}
          todos={todos}
          onLogWeek={(todo) => startEntry(defaultWorkDate(todo, today))}
        />
      )}
      {data.length === 0 ? (
        <EmptyLogbook
          agreement={agreement}
          meta={meta}
          canLog={canLog}
          open={composing}
          onOpen={() => startEntry()}
          draftDate={draftDate}
        />
      ) : (
        <Entries
          agreement={agreement}
          entries={data}
          meta={meta}
          canLog={canLog}
          selectedId={params.get("entry")}
          draftDate={draftDate}
        />
      )}
    </div>
  );
}

function EmptyLogbook({
  agreement,
  meta,
  canLog,
  open,
  onOpen,
  draftDate,
}: {
  agreement: AgreementSummary;
  meta: Totals;
  canLog: boolean;
  open: boolean;
  onOpen: () => void;
  draftDate?: string;
}) {
  const t = useT();
  return (
    <div className="flex flex-col gap-6">
      <EmptyState
        icon={NotebookPen}
        title={t("No entries yet")}
        description={`${meta.startDate ? `${t("Your agreement starts {date}.", { date: formatDate(meta.startDate) })} ` : ""}${t("Log once a week, even short weeks. Only verified entries appear on your public portfolio.")}`}
        action={
          canLog && (
            <Button onClick={onOpen}>
              <Plus aria-hidden size={20} strokeWidth={1.75} />
              {t("Log your first week")}
            </Button>
          )
        }
      />
      {open && (
        <EntryForm
          key={draftDate ?? "new"}
          agreement={agreement}
          roles={meta.roles ?? []}
          defaultDate={draftDate}
        />
      )}
    </div>
  );
}

function Entries({
  agreement,
  entries,
  meta,
  canLog,
  selectedId,
  draftDate,
}: {
  agreement: AgreementSummary;
  entries: Entry[];
  meta: Totals;
  canLog: boolean;
  selectedId: string | null;
  draftDate?: string;
}) {
  const t = useT();
  const [initialId] = useState(
    () => (entries.find((e) => e.status === "returned") ?? entries[0])?.id,
  );
  const selected =
    entries.find((e) => e.id === selectedId) ??
    entries.find((e) => e.id === initialId) ??
    entries[0];
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={t("Verified hours")} value={formatHours(meta.verifiedMinutes)} />
        <StatCard label={t("Verified")} value={meta.verified} extra={<Badge status="verified" />} />
        <StatCard label={t("Pending")} value={meta.pending} extra={<Badge status="pending" />} />
        <StatCard label={t("Returned")} value={meta.returned} extra={<Badge status="returned" />} />
      </div>
      <Alert tone="info">
        {t("Edits after verification create a new version and show on the record.")}
      </Alert>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <section aria-label={t("Weeks")} className="flex flex-col gap-3">
          {entries.map((entry) => (
            <RecordCard
              key={entry.id}
              entry={entry}
              selected={entry.id === selected?.id}
              href={`/student/logbook?agreement=${agreement.id}&entry=${entry.id}`}
            />
          ))}
        </section>
        <div className="flex flex-col gap-4">
          {selected && (
            <EntryDetail
              key={selected.id}
              entry={selected}
              agreement={agreement}
              roles={meta.roles ?? []}
              canLog={canLog}
            />
          )}
          {canLog && (
            <EntryForm
              key={draftDate ?? "new"}
              agreement={agreement}
              roles={meta.roles ?? []}
              defaultDate={draftDate}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function versionCaption(version: EntryVersion, t: T) {
  if (version.status === "verified" && version.verifiedAt) {
    return t("verified {date}", { date: formatDate(version.verifiedAt) });
  }
  if (version.status === "returned" && version.returnedAt) {
    return t("returned {date}", { date: formatDate(version.returnedAt) });
  }
  if (version.status === "pending" && version.submittedAt) {
    return t("submitted {date}", { date: formatDate(version.submittedAt) });
  }
  return t("draft, not submitted");
}

function EntryVersions({ entryId }: { entryId: string }) {
  const t = useT();
  const detail = useEntry(entryId);
  if (detail.isError) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FieldError>{t("We could not load the version history.")}</FieldError>
        <Button variant="tertiary" size="sm" onClick={() => detail.refetch()}>
          {t("Try again")}
        </Button>
      </div>
    );
  }
  const versions = [...(detail.data?.versions ?? [])].sort((a, b) => b.versionNo - a.versionNo);
  if (versions.length < 2) return null;
  return (
    <section aria-label={t("Version history")} className="flex flex-col gap-2">
      <h3 className="text-body-sm font-medium">{t("Version history")}</h3>
      <ol className="flex flex-col gap-2">
        {versions.map((version) => (
          <li
            key={version.versionNo}
            className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-body-sm"
          >
            <span>
              {t("Version {version} · {hours} ·", {
                version: version.versionNo,
                hours: formatHours(version.minutes),
              })}{" "}
              <span className="text-text-muted">{versionCaption(version, t)}</span>
            </span>
            <Badge status={version.status} />
          </li>
        ))}
      </ol>
    </section>
  );
}

function EntryDetail({
  entry,
  agreement,
  roles,
  canLog,
}: {
  entry: Entry;
  agreement: AgreementSummary;
  roles: Schemas["RoleWithDegree"][];
  canLog: boolean;
}) {
  const t = useT();
  const [file, setFile] = useState<File | null>(null);
  const [done, setDone] = useState(false);
  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<unknown>(null);
  const update = useUpdateEntry();
  const submit = useSubmitEntry();
  const { current } = entry;
  const editable = canLog && (entry.status === "returned" || entry.status === "draft");
  const error = uploadError ?? update.error ?? submit.error;

  if (editing) {
    return (
      <EntryForm
        agreement={agreement}
        roles={roles}
        entry={entry}
        autoFocus
        onDone={() => setEditing(false)}
      />
    );
  }

  const resubmit = async () => {
    setDone(false);
    setUploadError(null);
    try {
      if (file) {
        setUploading(true);
        let meta;
        try {
          meta = await uploadEvidence(file);
        } catch (error) {
          setUploadError(error);
          return;
        } finally {
          setUploading(false);
        }
        await update.mutateAsync({
          entryId: entry.id,
          body: {
            workDate: current.workDate,
            minutes: current.minutes,
            role: current.role,
            description: current.description,
            evidenceUrl: current.evidenceUrl,
            fileId: meta.id,
            submit: false,
          },
        });
      }
      await submit.mutateAsync(entry.id);
      setDone(true);
    } catch {
      setDone(false);
    }
  };

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-h3">{t("Week {week} entry", { week: entry.weekNo })}</h2>
        <Badge status={entry.status} />
      </div>
      {entry.status === "returned" && current.returnNote && (
        <Alert
          tone="error"
          icon={MessageSquareText}
          title={`${t("Note from {name}", { name: agreement.owner.name })}${current.returnedAt ? ` · ${formatDate(current.returnedAt)}` : ""}`}
        >
          &ldquo;{current.returnNote}&rdquo;
        </Alert>
      )}
      <dl className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-4 gap-y-3 text-body-sm">
        <dt className="text-text-muted">{t("Role")}</dt>
        <dd>{t(roleLabel(current.role))}</dd>
        <dt className="text-text-muted">{t("Hours")}</dt>
        <dd>{formatHours(current.minutes)}</dd>
        <dt className="text-text-muted">{t("Work")}</dt>
        <dd className="whitespace-pre-line">{current.description}</dd>
        <dt className="text-text-muted">{t("Record")}</dt>
        <dd className="font-mono text-mono">
          {entry.code} · v{current.versionNo}
        </dd>
      </dl>
      {(current.file || editable) && (
        <div className="flex flex-col gap-1.5">
          <span className="text-body-sm font-medium">{t("Attachment")}</span>
          {current.file && <FileRow file={current.file} />}
          {editable && <EvidencePicker file={file} onFileChange={setFile} />}
        </div>
      )}
      {entry.status === "verified" && current.verifiedBy && current.verifiedAt && (
        <p className="text-body-sm text-text-muted">
          {t("Verified by {name} on {date}.", {
            name: current.verifiedBy.name,
            date: formatDate(current.verifiedAt),
          })}
        </p>
      )}
      {entry.status === "pending" && (
        <p className="text-body-sm text-text-muted">
          {t("Waiting for {name} to verify.", { name: agreement.owner.name })}
        </p>
      )}
      {editable && (
        <Button
          className="w-full"
          onClick={resubmit}
          loading={uploading || update.isPending || submit.isPending}
        >
          <Send aria-hidden size={20} strokeWidth={1.75} />
          {entry.status === "returned" ? t("Resubmit for verification") : t("Submit entry")}
        </Button>
      )}
      {canLog && entry.status !== "pending" && (
        <Button variant="secondary" className="w-full" onClick={() => setEditing(true)}>
          <Pencil aria-hidden size={20} strokeWidth={1.75} />
          {t("Edit entry")}
        </Button>
      )}
      {error && <FieldError>{failureText(t, error)}</FieldError>}
      {done && (
        <p aria-live="polite" className="flex flex-col gap-1 text-body-sm text-verified">
          {t("Sent to {name} for verification.", { name: agreement.owner.name })}
          <PrototypeLink persona="owner" href="/owner/verify">
            {t("Prototype: continue as owner")}
          </PrototypeLink>
        </p>
      )}
      <EntryVersions entryId={entry.id} />
    </Card>
  );
}

const formFields = ["workDate", "hours", "role", "description"] as const;

function EntryForm({
  agreement,
  roles,
  entry,
  autoFocus,
  onDone,
  defaultDate,
}: {
  agreement: AgreementSummary;
  roles: Schemas["RoleWithDegree"][];
  entry?: Entry;
  autoFocus?: boolean;
  onDone?: () => void;
  defaultDate?: string;
}) {
  const t = useT();
  const create = useCreateEntry(agreement.id);
  const update = useUpdateEntry();
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<unknown>(null);
  const [action, setAction] = useState<"draft" | "submit">("submit");
  const [created, setCreated] = useState<Entry | null>(null);
  const [existingId, setExistingId] = useState<string>();
  const form = useForm<EntryValues>({
    resolver: zodResolver(entrySchema),
    defaultValues: entry
      ? {
          workDate: entry.current.workDate,
          hours: entry.current.minutes / 60,
          role: entry.current.role,
          description: entry.current.description,
        }
      : {
          workDate: defaultDate ?? "",
          hours: 0,
          role: "" as EntryValues["role"],
          description: "",
        },
  });
  const { register, control, setError, formState, setValue, reset } = form;
  const hours = useWatch({ control, name: "hours" });
  const description = useWatch({ control, name: "description" });
  const errors = formState.errors;
  const failure = uploadError ?? (entry ? update.error : create.error);
  const busy = create.isPending || update.isPending || uploading;
  const today = todayInJakarta();
  const title = entry ? t("Edit week {week}", { week: entry.weekNo }) : t("New entry");

  const save = (submit: boolean) =>
    form.handleSubmit(async (values) => {
      setAction(submit ? "submit" : "draft");
      setCreated(null);
      setExistingId(undefined);
      setUploadError(null);
      try {
        let fileId = entry?.current.file?.id;
        if (file) {
          setUploading(true);
          try {
            fileId = (await uploadEvidence(file)).id;
          } catch (error) {
            setUploadError(error);
            return;
          } finally {
            setUploading(false);
          }
        }
        const body = {
          ...toEntryInput(values, submit),
          fileId,
          evidenceUrl: entry?.current.evidenceUrl,
        };
        if (entry) {
          await update.mutateAsync({ entryId: entry.id, body });
          onDone?.();
          return;
        }
        const saved = await create.mutateAsync(body);
        reset();
        setFile(null);
        setCreated(saved);
      } catch (error) {
        if (error instanceof ApiError && error.code === "entry_exists_for_week") {
          setExistingId(error.fields.entryId);
          return;
        }
        if (error instanceof ApiError && error.fields.minutes) {
          setError("hours", { type: "server", message: error.fields.minutes });
        }
        applyServerErrors(error, setError);
      }
    });

  return (
    <Card id={entry ? undefined : "new"} className="flex scroll-mt-24 flex-col gap-4">
      <h2 className="text-h3">{title}</h2>
      {entry?.status === "verified" && (
        <Alert tone="info">
          {t(
            "Saving creates version {next} and sends it to {name} for verification. Version {version} stays on the record.",
            {
              next: entry.current.versionNo + 1,
              name: agreement.owner.name,
              version: entry.current.versionNo,
            },
          )}
        </Alert>
      )}
      <form aria-label={title} onSubmit={save(true)} noValidate className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("Date")} required error={errors.workDate?.message}>
            <Input
              type="date"
              min={entry?.weekStart}
              max={entry && entry.weekEnd < today ? entry.weekEnd : today}
              autoFocus={autoFocus}
              {...register("workDate")}
            />
          </Field>
          <Field label={t("Hours")} required error={errors.hours?.message}>
            <HoursStepper
              step={0.5}
              min={0}
              max={40}
              value={hours}
              onValueChange={(value) =>
                setValue("hours", value, { shouldValidate: formState.isSubmitted })
              }
            />
          </Field>
        </div>
        <Field label={t("Agreed role")} required error={errors.role?.message}>
          <select className={cn(controlClasses, "h-12 md:h-10")} {...register("role")}>
            <option value="">{t("Choose a role from your agreement")}</option>
            {roles.map((r) => (
              <option key={r.role} value={r.role}>
                {t(roleLabel(r.role))}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label={t("What did you do?")}
          required
          error={errors.description?.message}
          counter={`${description.length} / 600`}
        >
          <Textarea
            maxLength={600}
            placeholder={t("For example: interviewed 4 commuters at Stasiun Depok, uploaded notes")}
            {...register("description")}
          />
        </Field>
        {entry?.current.file && !file && <FileRow file={entry.current.file} />}
        <EvidencePicker file={file} onFileChange={setFile} />
        {existingId ? (
          <div className="flex flex-wrap items-center gap-x-3">
            <FieldError>{t("You already have an entry for this week.")}</FieldError>
            <Link
              href={`/student/logbook?agreement=${agreement.id}&entry=${existingId}`}
              className="inline-flex min-h-11 items-center font-medium text-paper-blue underline-offset-4 hover:underline"
            >
              {t("Open that entry")}
            </Link>
          </div>
        ) : (
          failure &&
          !formFields.some((name) => errors[name]) && (
            <FieldError>{failureText(t, failure)}</FieldError>
          )
        )}
        <p aria-live="polite" className="text-body-sm text-verified empty:hidden">
          {created
            ? created.status === "draft"
              ? t("Week {week} saved as a draft.", { week: created.weekNo })
              : t("Week {week} sent to {name} for verification.", {
                  week: created.weekNo,
                  name: agreement.owner.name,
                })
            : ""}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          {entry && (
            <Button variant="tertiary" onClick={onDone} disabled={busy}>
              {t("Cancel")}
            </Button>
          )}
          {(!entry || entry.status === "draft") && (
            <Button
              variant="tertiary"
              onClick={save(false)}
              disabled={busy}
              loading={busy && action === "draft"}
            >
              {t("Save draft")}
            </Button>
          )}
          <Button type="submit" disabled={busy} loading={busy && action === "submit"}>
            {entry?.status === "returned" ? t("Resubmit for verification") : t("Submit entry")}
          </Button>
        </div>
      </form>
    </Card>
  );
}
