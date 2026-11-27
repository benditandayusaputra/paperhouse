"use client";

import { Handshake, MessageSquareText, NotebookPen, Plus, RefreshCw, Send } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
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
import { errorCode } from "@/lib/api/errors";
import type { Schemas } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate, formatHours, formatWeeklyHours } from "@/lib/format";
import { applyServerErrors, zodResolver } from "@/lib/forms";

type AgreementSummary = Schemas["AgreementSummary"];
type Totals = Schemas["LogbookTotals"];

function LoadingLogbook() {
  return (
    <div aria-busy="true" aria-label="Loading logbook" className="flex flex-col gap-3">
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

function LogbookError({ onRetry }: { onRetry: () => void }) {
  return (
    <Alert
      tone="error"
      title="We could not load your logbook"
      action={
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw aria-hidden size={16} strokeWidth={1.75} />
          Try again
        </Button>
      }
    >
      Your entries are safe. Drafts are kept on this device until you are back online.
    </Alert>
  );
}

export function Logbook() {
  const params = useSearchParams();
  const agreements = useAgreements("student");
  const list = agreements.data ?? [];
  const agreement =
    list.find((a) => a.id === params.get("agreement")) ??
    list.find((a) => a.status === "active") ??
    list[0];
  const entries = useEntries(agreement?.id);

  const header = (subtitle?: string, action?: ReactNode) => (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-col gap-1">
        <MockDataLabel className="self-start" />
        <h1 className="text-h1">Logbook</h1>
        {subtitle && <p className="text-text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );

  if (agreements.isPending || (agreement && entries.isPending)) {
    return (
      <div className="flex flex-col gap-6">
        {header()}
        <LoadingLogbook />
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
          Error code{" "}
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
          title="No agreement yet"
          description="You can log work once you and a project owner approve a Research Agreement."
          action={
            <Button asChild variant="secondary">
              <Link href="/student/applications">View my applications</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const { data, meta } = entries.data;
  const canLog = agreement.status === "active";
  const subtitle = `${agreement.project.title} · ${formatWeeklyHours(meta.agreedMinutesPerWeek / 60)} agreed`;
  const newButton = canLog ? (
    <Button asChild>
      <a href="#new">
        <Plus aria-hidden size={20} strokeWidth={1.75} />
        New entry
      </a>
    </Button>
  ) : null;

  return (
    <div className="flex flex-col gap-6">
      {header(subtitle, newButton)}
      {!canLog && (
        <Alert
          tone="warning"
          title="Agreement not active yet"
          action={
            <Button asChild variant="secondary" size="sm">
              <Link href={`/student/agreements/${agreement.id}`}>Open agreement</Link>
            </Button>
          }
        >
          You can log work after both sides approve the agreement.
        </Alert>
      )}
      {data.length === 0 ? (
        <EmptyLogbook agreement={agreement} meta={meta} canLog={canLog} />
      ) : (
        <Entries
          agreement={agreement}
          entries={data}
          meta={meta}
          canLog={canLog}
          selectedId={params.get("entry")}
        />
      )}
    </div>
  );
}

function EmptyLogbook({
  agreement,
  meta,
  canLog,
}: {
  agreement: AgreementSummary;
  meta: Totals;
  canLog: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-6">
      <EmptyState
        icon={NotebookPen}
        title="No entries yet"
        description={`${meta.startDate ? `Your agreement starts ${formatDate(meta.startDate)}. ` : ""}Log once a week, even short weeks. Only verified entries appear on your public portfolio.`}
        action={
          canLog && (
            <Button onClick={() => setOpen(true)}>
              <Plus aria-hidden size={20} strokeWidth={1.75} />
              Log your first week
            </Button>
          )
        }
      />
      {open && <NewEntryForm agreement={agreement} roles={meta.roles ?? []} autoFocus />}
    </div>
  );
}

function Entries({
  agreement,
  entries,
  meta,
  canLog,
  selectedId,
}: {
  agreement: AgreementSummary;
  entries: Entry[];
  meta: Totals;
  canLog: boolean;
  selectedId: string | null;
}) {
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
        <StatCard label="Verified hours" value={formatHours(meta.verifiedMinutes)} />
        <StatCard label="Verified" value={meta.verified} extra={<Badge status="verified" />} />
        <StatCard label="Pending" value={meta.pending} extra={<Badge status="pending" />} />
        <StatCard label="Returned" value={meta.returned} extra={<Badge status="returned" />} />
      </div>
      <Alert tone="info">
        Edits after verification create a new version and show on the record.
      </Alert>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <section aria-label="Weeks" className="flex flex-col gap-3">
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
          {selected && <EntryDetail key={selected.id} entry={selected} agreement={agreement} />}
          {canLog && <NewEntryForm agreement={agreement} roles={meta.roles ?? []} />}
        </div>
      </div>
    </div>
  );
}

function EntryDetail({ entry, agreement }: { entry: Entry; agreement: AgreementSummary }) {
  const [file, setFile] = useState<File | null>(null);
  const [done, setDone] = useState(false);
  const [uploading, setUploading] = useState(false);
  const update = useUpdateEntry();
  const submit = useSubmitEntry();
  const { current } = entry;
  const editable = entry.status === "returned" || entry.status === "draft";
  const error = update.error ?? submit.error;

  const resubmit = async () => {
    setDone(false);
    try {
      if (file) {
        setUploading(true);
        const meta = await uploadEvidence(file).finally(() => setUploading(false));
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
        <h2 className="text-h3">Week {entry.weekNo} entry</h2>
        <Badge status={entry.status} />
      </div>
      {entry.status === "returned" && current.returnNote && (
        <Alert
          tone="error"
          icon={MessageSquareText}
          title={`Note from ${agreement.owner.name}${current.returnedAt ? ` · ${formatDate(current.returnedAt)}` : ""}`}
        >
          &ldquo;{current.returnNote}&rdquo;
        </Alert>
      )}
      <dl className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-4 gap-y-3 text-body-sm">
        <dt className="text-text-muted">Role</dt>
        <dd>{roleLabel(current.role)}</dd>
        <dt className="text-text-muted">Hours</dt>
        <dd>{formatHours(current.minutes)}</dd>
        <dt className="text-text-muted">Work</dt>
        <dd className="whitespace-pre-line">{current.description}</dd>
        <dt className="text-text-muted">Record</dt>
        <dd className="font-mono text-mono">
          {entry.code} · v{current.versionNo}
        </dd>
      </dl>
      {(current.file || editable) && (
        <div className="flex flex-col gap-1.5">
          <span className="text-body-sm font-medium">Attachment</span>
          {current.file && <FileRow file={current.file} />}
          {editable && <EvidencePicker file={file} onFileChange={setFile} />}
        </div>
      )}
      {entry.status === "verified" && current.verifiedBy && current.verifiedAt && (
        <p className="text-body-sm text-text-muted">
          Verified by {current.verifiedBy.name} on {formatDate(current.verifiedAt)}.
        </p>
      )}
      {entry.status === "pending" && (
        <p className="text-body-sm text-text-muted">
          Waiting for {agreement.owner.name} to verify.
        </p>
      )}
      {editable && (
        <Button
          className="w-full"
          onClick={resubmit}
          loading={uploading || update.isPending || submit.isPending}
        >
          <Send aria-hidden size={20} strokeWidth={1.75} />
          {entry.status === "returned" ? "Resubmit for verification" : "Submit entry"}
        </Button>
      )}
      {error && <FieldError>{error.message}</FieldError>}
      {done && (
        <p aria-live="polite" className="flex flex-col gap-1 text-body-sm text-verified">
          Sent to {agreement.owner.name} for verification.
          <PrototypeLink persona="owner" href="/owner/verify">
            Prototype: continue as owner
          </PrototypeLink>
        </p>
      )}
    </Card>
  );
}

function NewEntryForm({
  agreement,
  roles,
  autoFocus,
}: {
  agreement: AgreementSummary;
  roles: Schemas["RoleWithDegree"][];
  autoFocus?: boolean;
}) {
  const create = useCreateEntry(agreement.id);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [created, setCreated] = useState<Entry | null>(null);
  const form = useForm<EntryValues>({
    resolver: zodResolver(entrySchema),
    defaultValues: { workDate: "", hours: 0, role: "" as EntryValues["role"], description: "" },
  });
  const { register, control, setError, formState, setValue, reset } = form;
  const hours = useWatch({ control, name: "hours" });
  const description = useWatch({ control, name: "description" });
  const errors = formState.errors;

  const save = (submit: boolean) =>
    form.handleSubmit(async (values) => {
      setCreated(null);
      try {
        let fileId: string | undefined;
        if (file) {
          setUploading(true);
          fileId = (await uploadEvidence(file).finally(() => setUploading(false))).id;
        }
        const entry = await create.mutateAsync({ ...toEntryInput(values, submit), fileId });
        reset();
        setFile(null);
        setCreated(entry);
      } catch (error) {
        applyServerErrors(error, setError);
      }
    });

  return (
    <Card id="new" className="flex scroll-mt-24 flex-col gap-4">
      <h2 className="text-h3">New entry</h2>
      <form onSubmit={save(true)} noValidate className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Date" error={errors.workDate?.message}>
            <Input
              type="date"
              max={todayInJakarta()}
              autoFocus={autoFocus}
              {...register("workDate")}
            />
          </Field>
          <Field label="Hours" error={errors.hours?.message}>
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
        <Field label="Agreed role" error={errors.role?.message}>
          <select className={cn(controlClasses, "h-12 md:h-10")} {...register("role")}>
            <option value="">Choose a role from your agreement</option>
            {roles.map((r) => (
              <option key={r.role} value={r.role}>
                {roleLabel(r.role)}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="What did you do?"
          error={errors.description?.message}
          counter={`${description.length} / 600`}
        >
          <Textarea
            maxLength={600}
            placeholder="For example: interviewed 4 commuters at Stasiun Depok, uploaded notes"
            {...register("description")}
          />
        </Field>
        <EvidencePicker file={file} onFileChange={setFile} />
        {create.error && !Object.keys(errors).length && (
          <FieldError>{create.error.message}</FieldError>
        )}
        <p aria-live="polite" className="text-body-sm text-verified empty:hidden">
          {created
            ? created.status === "draft"
              ? `Week ${created.weekNo} saved as a draft.`
              : `Week ${created.weekNo} sent to ${agreement.owner.name} for verification.`
            : ""}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="tertiary" onClick={save(false)} disabled={create.isPending || uploading}>
            Save draft
          </Button>
          <Button type="submit" loading={create.isPending || uploading}>
            Submit entry
          </Button>
        </div>
      </form>
    </Card>
  );
}
