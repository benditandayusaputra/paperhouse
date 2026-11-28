"use client";

import { Clock, FilePen, MessageSquareText, NotebookPen, Signature, X } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { AgreementDocument } from "@/components/domain/agreement-document";
import { AgreementChangeList } from "@/components/domain/change-diff-table";
import { MockDataLabel, PrototypeLink } from "@/components/domain/prototype";
import { VersionHistory } from "@/components/domain/version-history";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FieldError } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { Textarea } from "@/components/ui/textarea";
import { AgreementGate } from "@/features/agreements/agreement-gate";
import { AgreementStatusBadge } from "@/features/agreements/agreement-list";
import {
  useApproveAgreement,
  useRequestChange,
  type Agreement,
  type AgreementVersion,
} from "@/features/agreements/queries";
import { changeRequestSchema, type ChangeRequestValues } from "@/features/agreements/schema";
import { useT } from "@/i18n/i18n";
import { formatDate } from "@/lib/format";
import { applyServerErrors, zodResolver } from "@/lib/forms";

export function AgreementReview() {
  const { id } = useParams<{ id: string }>();
  return (
    <AgreementGate agreementId={id} backHref="/student/agreements">
      {(agreement) => <Review agreement={agreement} />}
    </AgreementGate>
  );
}

function Review({ agreement }: { agreement: Agreement }) {
  const t = useT();
  const visible = agreement.versions.filter((v) => v.status !== "draft");
  const [version] = visible;
  const approve = useApproveAgreement(agreement.id);
  const [asking, setAsking] = useState(false);

  if (!version) {
    return (
      <EmptyState
        icon={FilePen}
        title={t("Your agreement is being drafted")}
        description={t(
          "{name} is preparing the first version. You will get a notification when it is ready.",
          { name: agreement.owner.name },
        )}
      />
    );
  }

  const awaiting = version.status === "sent";
  const approved = version.status === "approved";
  const isLatest = version === agreement.versions[0];
  const changes = isLatest ? (agreement.latestChanges ?? []) : [];
  const requested = agreement.versions.find(
    (v) => v.versionNo === version.versionNo - 1 && v.changeNote,
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <MockDataLabel className="self-start" />
          <h1 className="text-h1">{t("Research Agreement")}</h1>
          <p className="text-text-muted">
            {t("Read it carefully. Your roles here are what your portfolio will show.")}
          </p>
        </div>
        {awaiting ? (
          <Badge status="pending">{t("Awaiting your approval")}</Badge>
        ) : approved ? (
          <AgreementStatusBadge status={agreement.status} />
        ) : (
          <Badge status="returned">{t("Change requested")}</Badge>
        )}
      </div>

      {approved && (
        <Alert
          tone="success"
          action={
            <Button asChild size="sm">
              <Link href={`/student/logbook?agreement=${agreement.id}`}>
                <NotebookPen aria-hidden size={20} strokeWidth={1.75} />
                {t("Open logbook")}
              </Link>
            </Button>
          }
        >
          {t("Both sides approved version {version}.", { version: version.versionNo })}
          {agreement.firstLogDue &&
            ` ${t("Your first weekly log is due Friday, {date}.", { date: formatDate(agreement.firstLogDue) })}`}
        </Alert>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <AgreementDocument agreement={agreement} version={version} previous={visible[1]} />
        <aside className="flex flex-col gap-4">
          <Card className="flex flex-col gap-4">
            <h2 className="text-h3">{t("Approval")}</h2>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-body-sm">
                <Avatar initials={agreement.owner.initials} />
                {agreement.owner.name}
              </span>
              <Badge status="verified">{t("Approved")}</Badge>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-body-sm">
                <Avatar initials={agreement.student.initials} />
                {t("You")}
              </span>
              {approved || version.status === "superseded" ? (
                <Badge status="verified">{t("Approved")}</Badge>
              ) : awaiting ? (
                <Badge status="pending" icon={Clock}>
                  {t("Your turn")}
                </Badge>
              ) : (
                <Badge status="returned">{t("Change requested")}</Badge>
              )}
            </div>
            {awaiting && (
              <div className="flex flex-col gap-2">
                <Button
                  loading={approve.isPending}
                  onClick={() => approve.mutate(version.versionNo)}
                  className="w-full"
                >
                  <Signature aria-hidden size={20} strokeWidth={1.75} />
                  {t("Approve version {version}", { version: version.versionNo })}
                </Button>
                <Button variant="secondary" className="w-full" onClick={() => setAsking(true)}>
                  <MessageSquareText aria-hidden size={20} strokeWidth={1.75} />
                  {t("Request change")}
                </Button>
                {approve.error && <FieldError>{approve.error.message}</FieldError>}
                <span className="text-caption text-text-muted">
                  {t(
                    "Approving records your name and the time. You can still request changes later; that creates version {version}.",
                    { version: version.versionNo + 1 },
                  )}
                </span>
              </div>
            )}
            {version.status === "change_requested" && (
              <p className="text-body-sm text-text-muted">
                {t("{name} will send a new version. You will get a notification.", {
                  name: agreement.owner.name,
                })}
              </p>
            )}
            {agreement.status === "change_requested" && (
              <PrototypeLink persona="owner" href={`/owner/agreements/${agreement.id}`}>
                {t("Prototype: continue as owner")}
              </PrototypeLink>
            )}
          </Card>

          {changes.length > 0 && (
            <Card variant="flat" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-h3">
                  {t("What changed in v{version}", { version: version.versionNo })}
                </h2>
                <Badge status="active" icon={FilePen}>
                  {changes.length === 1
                    ? t("{count} change", { count: changes.length })
                    : t("{count} changes", { count: changes.length })}
                </Badge>
              </div>
              <AgreementChangeList changes={changes} />
              {requested?.changeNote && (
                <p className="text-body-sm text-text-muted">
                  &ldquo;{requested.changeNote}&rdquo;{" "}
                  {t("Requested by {name} on {date}.", {
                    name: agreement.student.name,
                    date: formatDate(requested.changeRequestedAt ?? requested.createdAt),
                  })}
                </p>
              )}
            </Card>
          )}

          <Card variant="flat" className="flex flex-col gap-3">
            <h2 className="text-h3">{t("Version history")}</h2>
            <VersionHistory
              versions={visible}
              viewer="student"
              names={{ owner: agreement.owner.name, student: agreement.student.name }}
            />
          </Card>
        </aside>
      </div>
      <RequestChangeDialog
        open={asking}
        onOpenChange={setAsking}
        agreementId={agreement.id}
        version={version}
      />
    </div>
  );
}

function RequestChangeDialog({
  open,
  onOpenChange,
  agreementId,
  version,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  agreementId: string;
  version: AgreementVersion;
}) {
  const t = useT();
  const requestChange = useRequestChange(agreementId);
  const { register, handleSubmit, control, setError, formState, reset } =
    useForm<ChangeRequestValues>({
      resolver: zodResolver(changeRequestSchema),
      defaultValues: { note: "" },
    });
  const note = useWatch({ control, name: "note" });
  const submit = handleSubmit(async ({ note }) => {
    try {
      await requestChange.mutateAsync({ version: version.versionNo, note });
      reset();
      onOpenChange(false);
    } catch (error) {
      applyServerErrors(error, setError);
    }
  });
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-scrim/40" />
        <Dialog.Content className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md flex-col gap-4 rounded-sheet bg-surface p-6 shadow-modal md:top-1/2 md:bottom-auto md:-translate-y-1/2">
          <div className="flex items-start justify-between gap-3">
            <Dialog.Title className="text-h3 text-ink-navy">{t("Request a change")}</Dialog.Title>
            <Dialog.Close asChild>
              <IconButton aria-label={t("Close")}>
                <X aria-hidden strokeWidth={1.75} />
              </IconButton>
            </Dialog.Close>
          </div>
          <Dialog.Description className="text-body-sm text-text-muted">
            {t(
              "The owner sees your note and drafts version {next}. Version {version} stays unapproved until then.",
              { next: version.versionNo + 1, version: version.versionNo },
            )}
          </Dialog.Description>
          <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            <Field
              label={t("What should change?")}
              required
              error={formState.errors.note?.message}
              counter={`${note.length} / 500`}
            >
              <Textarea
                maxLength={500}
                placeholder={t("For example: can we lower it to 6 h during midterms?")}
                {...register("note")}
              />
            </Field>
            {requestChange.error && !formState.errors.note && (
              <FieldError>{requestChange.error.message}</FieldError>
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Dialog.Close asChild>
                <Button variant="tertiary">{t("Cancel")}</Button>
              </Dialog.Close>
              <Button type="submit" loading={requestChange.isPending}>
                <MessageSquareText aria-hidden size={20} strokeWidth={1.75} />
                {t("Send request")}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
