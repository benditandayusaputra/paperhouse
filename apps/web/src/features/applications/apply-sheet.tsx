"use client";

import { CircleCheck, Paperclip, Send, Upload, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { HoursStepper } from "@/components/domain/hours-stepper";
import type { PublicNeed } from "@/components/domain/project-body";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Field, FieldError, RequiredMark } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/features/me/queries";
import { useT } from "@/i18n/i18n";
import { ApiError } from "@/lib/api/errors";
import { formatDate, formatTime } from "@/lib/format";
import { applyServerErrors, zodResolver } from "@/lib/forms";
import { uploadCv, useApply, type FileMeta, type StudentApplication } from "./queries";
import {
  applySchema,
  cvProblem,
  preferredDays,
  toApplicationInput,
  type ApplyValues,
} from "./schema";
import { Sheet } from "./sheet";
import { ApplicationTimeline } from "./status";

type ApplySheetProps = {
  need: PublicNeed;
  project: { slug: string; title: string; owner: { name: string }; startDate?: string };
  onClose: () => void;
};

function today() {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function lowerFirst(text: string) {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

export function ApplySheet({ need, project, onClose }: ApplySheetProps) {
  const t = useT();
  const [sent, setSent] = useState<StudentApplication | null>(null);
  return (
    <Sheet
      open
      onClose={onClose}
      title={t("Apply: {title}", { title: lowerFirst(need.title) })}
      description={project.title}
    >
      {sent ? (
        <Done application={sent} ownerName={project.owner.name} />
      ) : (
        <ApplyForm need={need} project={project} onClose={onClose} onSent={setSent} />
      )}
    </Sheet>
  );
}

function Done({ application, ownerName }: { application: StudentApplication; ownerName: string }) {
  const t = useT();
  return (
    <div className="flex flex-col items-center gap-4 py-4 text-center">
      <span className="flex size-18 items-center justify-center rounded-full bg-verified-bg text-verified">
        <CircleCheck aria-hidden size={32} strokeWidth={1.75} />
      </span>
      <p role="status" className="text-h2 text-ink-navy">
        {t("Application sent")}
      </p>
      <p className="max-w-90 text-body-sm text-text-muted">
        {t(
          "{owner} will review it. We will notify you when the status changes. You can withdraw any time before you are accepted.",
          { owner: ownerName },
        )}
      </p>
      <div className="w-full max-w-80 text-left">
        <ApplicationTimeline
          items={[
            {
              label: "Submitted",
              at: `${formatDate(application.submittedAt)}, ${formatTime(application.submittedAt)}`,
              state: "done",
            },
            { label: "Shortlisted", state: "upcoming" },
            { label: "Accepted or declined", state: "upcoming" },
          ]}
        />
      </div>
      <Button asChild className="w-full max-w-80">
        <Link href="/student/applications">{t("View my applications")}</Link>
      </Button>
    </div>
  );
}

function ApplyForm({
  need,
  project,
  onClose,
  onSent,
}: ApplySheetProps & { onSent: (application: StudentApplication) => void }) {
  const t = useT();
  const me = useMe().data;
  const apply = useApply(need.id, project.slug);
  const [cv, setCv] = useState<FileMeta | null>(null);
  const [cvError, setCvError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const start = project.startDate && project.startDate > today() ? project.startDate : today();

  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<ApplyValues>({
    resolver: zodResolver(applySchema),
    defaultValues: {
      motivation: "",
      hoursPerWeek: need.hoursPerWeek ?? 6,
      availableFrom: start,
      preferredDays: ["weekdays"],
      cvFileId: "",
      shareProfile: false,
    },
  });
  const motivation = useWatch({ control, name: "motivation" });

  const chooseCv = async (file: File | undefined) => {
    if (!file) return;
    const problem = cvProblem(file);
    if (problem) {
      setCvError(problem);
      return;
    }
    setCvError(null);
    setUploading(true);
    try {
      const meta = await uploadCv(file);
      setCv(meta);
      setValue("cvFileId", meta.id);
    } catch (error) {
      setCvError(
        error instanceof Error ? error.message : "We could not upload your CV. Try again.",
      );
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const removeCv = () => {
    setCv(null);
    setValue("cvFileId", "");
  };

  const submit = handleSubmit((values) =>
    apply.mutate(toApplicationInput(values), {
      onSuccess: onSent,
      onError: (error) => applyServerErrors(error, setError),
    }),
  );

  const formError =
    apply.error instanceof ApiError && Object.keys(apply.error.fields).length === 0
      ? t(apply.error.message)
      : apply.isError && !(apply.error instanceof ApiError)
        ? t("We could not send your application. Check your connection and try again.")
        : null;

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <section
        aria-label={t("Your profile")}
        className="flex flex-col gap-3 rounded-card border border-border bg-canvas p-4"
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-caption text-text-muted">
            {t("Your profile, shared as it is now")}
          </span>
          <Link
            href="/profile"
            className="text-body-sm font-medium text-paper-blue hover:underline"
          >
            {t("Edit profile")}
          </Link>
        </div>
        {me && (
          <>
            <div className="flex items-center gap-3">
              <Avatar initials={me.initials} size="lg" />
              <div className="flex flex-col">
                <span className="text-body-sm font-semibold">{me.name}</span>
                <span className="text-body-sm text-text-muted">
                  {[
                    me.program,
                    me.semester ? t("Semester {semester}", { semester: me.semester }) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
            </div>
            {me.skills.length > 0 && (
              <ul aria-label={t("Your skills")} className="flex flex-wrap gap-2">
                {me.skills.map((skill) => (
                  <li key={skill}>
                    <Chip>{skill}</Chip>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {need.matchPercent !== undefined && (
          <Chip variant="match" className="self-start">
            {t("{percent}% skill match", { percent: need.matchPercent })}
          </Chip>
        )}
      </section>

      <Field
        label={t("Motivation")}
        required
        hint="Why this role fits you. The owner reads this first."
        counter={`${motivation.length} / 500`}
        error={errors.motivation?.message}
      >
        <Textarea rows={5} maxLength={500} className="min-h-32" {...register("motivation")} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          control={control}
          name="hoursPerWeek"
          render={({ field }) => (
            <Field
              label={t("Hours you can give")}
              required
              hint="Per week"
              error={errors.hoursPerWeek?.message}
            >
              <HoursStepper
                min={1}
                max={40}
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                name={field.name}
              />
            </Field>
          )}
        />
        <Field label={t("Available from")} required error={errors.availableFrom?.message}>
          <Input type="date" min={today()} {...register("availableFrom")} />
        </Field>
      </div>

      <fieldset
        className="flex flex-col gap-1"
        aria-describedby={errors.preferredDays ? "days-error" : undefined}
      >
        <legend className="mb-1 text-body-sm font-medium">
          {t("Preferred days")}
          <RequiredMark />
        </legend>
        <div className="flex flex-wrap gap-x-6">
          {preferredDays.map((day) => (
            <label
              key={day.value}
              className="flex min-h-11 cursor-pointer items-center gap-3 text-body-sm"
            >
              <input
                type="checkbox"
                value={day.value}
                {...register("preferredDays")}
                className="size-4.5 accent-paper-blue"
              />
              {t(day.label)}
            </label>
          ))}
        </div>
        {errors.preferredDays && (
          <FieldError id="days-error">{errors.preferredDays.message}</FieldError>
        )}
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="cv-file" className="text-body-sm font-medium">
          {t("CV (optional)")}
        </label>
        <input
          ref={fileInput}
          id="cv-file"
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          aria-describedby="cv-hint"
          onChange={(e) => chooseCv(e.target.files?.[0])}
        />
        {cv ? (
          <div className="flex items-center gap-3 rounded-control border border-border px-3 py-1">
            <Paperclip aria-hidden size={20} strokeWidth={1.75} className="text-text-muted" />
            <span className="min-w-0 grow truncate text-body-sm">{cv.name}</span>
            <span className="text-caption text-text-muted">
              {Math.ceil(cv.sizeBytes / 1024)} KB
            </span>
            <IconButton aria-label={t("Remove CV")} onClick={removeCv}>
              <X aria-hidden strokeWidth={1.75} />
            </IconButton>
          </div>
        ) : (
          <Button
            variant="secondary"
            className="self-start"
            loading={uploading}
            onClick={() => fileInput.current?.click()}
          >
            <Upload aria-hidden size={20} strokeWidth={1.75} />
            {t("Choose a PDF")}
          </Button>
        )}
        {(cvError || errors.cvFileId) && (
          <FieldError>{cvError ?? errors.cvFileId?.message}</FieldError>
        )}
        <p id="cv-hint" className="text-body-sm text-text-muted">
          {t("PDF, up to 5 MB.")}
        </p>
      </div>

      <div className="flex flex-col gap-1">
        <label className="flex cursor-pointer items-start gap-3 py-2 text-body-sm">
          <input
            type="checkbox"
            {...register("shareProfile")}
            aria-invalid={errors.shareProfile ? true : undefined}
            aria-describedby={errors.shareProfile ? "share-error" : undefined}
            aria-required
            className="mt-0.5 size-4.5 shrink-0 accent-paper-blue"
          />
          <span>
            {t("Share my profile with {owner} for this application.", {
              owner: project.owner.name,
            })}
            <RequiredMark />{" "}
            <span className="text-text-muted">
              {t("Your email stays hidden until you are accepted.")}
            </span>
          </span>
        </label>
        {errors.shareProfile && (
          <FieldError id="share-error">{errors.shareProfile.message}</FieldError>
        )}
      </div>

      {formError && (
        <Alert tone="error" title={t("Could not submit")}>
          {formError}
        </Alert>
      )}

      <div className="sticky -bottom-5 -mx-6 -mb-5 flex justify-end gap-2 border-t border-border bg-surface px-6 py-4">
        <Button variant="tertiary" onClick={onClose}>
          {t("Cancel")}
        </Button>
        <Button type="submit" loading={apply.isPending} disabled={uploading}>
          <Send aria-hidden size={20} strokeWidth={1.75} />
          {t("Submit application")}
        </Button>
      </div>
    </form>
  );
}
