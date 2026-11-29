"use client";

import { ArrowLeft, Check, Info, Sparkles, ToggleLeft } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import type { ZodType } from "zod";
import { creditRoles, needTypes } from "@/components/domain/need-card";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field, FieldError } from "@/components/ui/field";
import { controlClasses, Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useConfig } from "@/features/me/queries";
import { SkillsInput } from "@/features/onboarding/skills-input";
import { useOwnerProject, useSaveNeed } from "@/features/projects/queries";
import { ApplyByField } from "@/features/projects/need-form";
import { needSchemaFor, toNeedInput, type NeedFormValues } from "@/features/projects/schema";
import { useT } from "@/i18n/i18n";
import { ApiError, errorCode } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { applyServerErrors, zodResolver } from "@/lib/forms";
import { fromDraft, pendingConfirmations, type DraftKey, type PasteDraft } from "./draft";
import { useDraftFromPaste } from "./queries";

const maxLength = 2000;
const selectClasses = cn(controlClasses, "h-12 md:h-10");

function backHref(projectId: string) {
  return `/owner/projects/${projectId}/edit?step=2`;
}

function BackToForm({ projectId }: { projectId: string }) {
  const t = useT();
  return (
    <Button asChild variant="tertiary">
      <Link href={backHref(projectId)}>
        <ArrowLeft aria-hidden size={20} strokeWidth={1.75} />
        {t("Back to the form")}
      </Link>
    </Button>
  );
}

export function PasteScreen() {
  const { id } = useParams<{ id: string }>();
  const t = useT();
  const config = useConfig();
  const project = useOwnerProject(id);

  if (config.isPending || project.isPending) return <PageSkeleton label="Loading project" />;

  if (project.isError) {
    return (
      <ErrorState
        title={t("We could not load this project")}
        description={t("Check your connection and try again.")}
        code={errorCode("PST", project.error)}
        action={
          <Button variant="secondary" size="sm" onClick={() => project.refetch()}>
            {t("Try again")}
          </Button>
        }
      />
    );
  }

  const enabled = config.data?.features.pasteToPost ?? false;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-body-sm text-text-muted">{project.data.title}</span>
          <h1 className="text-h2 md:text-h1">{t("Paste to post")}</h1>
          <p className="text-body-sm text-text-muted">
            {t(
              "Turn a recruitment message into a need. You check every field before it goes live.",
            )}
          </p>
        </div>
        <BackToForm projectId={id} />
      </div>
      {enabled ? <PasteWorkspace projectId={id} /> : <Disabled projectId={id} />}
    </div>
  );
}

function Disabled({ projectId }: { projectId: string }) {
  const t = useT();
  return (
    <EmptyState
      icon={ToggleLeft}
      title={t("Paste to post is turned off")}
      description={t("Add the need with the form instead.")}
      action={<BackToForm projectId={projectId} />}
    />
  );
}

function PasteWorkspace({ projectId }: { projectId: string }) {
  const t = useT();
  const [message, setMessage] = useState("");
  const draft = useDraftFromPaste(projectId);
  const error = draft.error instanceof ApiError ? draft.error : undefined;
  const run = () => draft.mutate(message.trim());

  if (error?.status === 403) return <Disabled projectId={projectId} />;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="flex flex-col gap-4 self-start">
        <h2 className="text-h3">{t("Your message")}</h2>
        <Field
          label={t("Paste the recruitment message you already sent on WhatsApp")}
          required
          hint={t(
            "Phone numbers, emails, links and contact lines are removed before anything is sent to Gemini.",
          )}
          counter={t("{count} / 2,000", { count: message.length.toLocaleString("en") })}
        >
          <Textarea
            rows={10}
            maxLength={maxLength}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
        </Field>
        <Button
          className="self-start"
          disabled={!message.trim()}
          loading={draft.isPending}
          onClick={run}
        >
          {!draft.isPending && <Sparkles aria-hidden size={20} strokeWidth={1.75} />}
          {t("Draft with AI")}
        </Button>
        <Alert tone="info">
          {t(
            "AI-drafted fields are marked in purple. Nothing is published until you confirm each one.",
          )}
        </Alert>
        {draft.data?.redactedMessage && (
          <div className="flex flex-col gap-1.5">
            <h3 className="text-body-sm font-medium">{t("Redacted message sent to Gemini")}</h3>
            <p className="rounded-control bg-canvas p-3 text-body-sm whitespace-pre-wrap">
              {draft.data.redactedMessage}
            </p>
          </div>
        )}
      </Card>

      {draft.isPending ? (
        <Card
          role="status"
          aria-busy="true"
          aria-label={t("Drafting with AI")}
          className="flex flex-col gap-4"
        >
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-24 w-full" />
        </Card>
      ) : draft.data ? (
        <DraftForm key={draft.data.id} projectId={projectId} draft={draft.data} />
      ) : draft.isError ? (
        <DraftFailed projectId={projectId} error={error} onRetry={run} />
      ) : (
        <EmptyState
          icon={Sparkles}
          title={t("No draft yet")}
          description={t(
            "Paste a message and select Draft with AI. The drafted need appears here.",
          )}
        />
      )}
    </div>
  );
}

function DraftFailed({
  projectId,
  error,
  onRetry,
}: {
  projectId: string;
  error?: ApiError;
  onRetry: () => void;
}) {
  const t = useT();
  const limited = error?.status === 429;
  const invalid = error?.status === 422;
  return (
    <Card className="flex flex-col gap-4 self-start">
      <Alert
        tone={limited ? "warning" : "error"}
        title={
          limited
            ? t("You have reached the draft limit for this hour")
            : invalid
              ? t("Check your message")
              : t("Gemini could not draft this message")
        }
      >
        {limited
          ? t("Try again later, or fill the fields yourself.")
          : invalid
            ? t(error.message)
            : t("Fill the fields yourself or try again.")}
      </Alert>
      <div className="flex flex-wrap gap-2">
        {!limited && !invalid && (
          <Button variant="secondary" onClick={onRetry}>
            {t("Try again")}
          </Button>
        )}
        <Button asChild variant="tertiary">
          <Link href={backHref(projectId)}>{t("Fill the fields yourself")}</Link>
        </Button>
      </div>
    </Card>
  );
}

function DraftForm({ projectId, draft }: { projectId: string; draft: PasteDraft }) {
  const t = useT();
  const router = useRouter();
  const saveNeed = useSaveNeed(projectId);
  const period = useOwnerProject(projectId).data ?? {};
  const [initial] = useState(() => fromDraft(draft));
  const [confirmed, setConfirmed] = useState<ReadonlySet<DraftKey>>(new Set());
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<NeedFormValues>({
    resolver: zodResolver(needSchemaFor(period) as unknown as ZodType<NeedFormValues>),
    defaultValues: initial.values,
  });
  const { register, control, watch, formState } = form;
  const errors = formState.errors;
  const type = watch("type");
  const fields = draft.fields;
  const { required, pending, missing } = pendingConfirmations(type, initial.drafted, confirmed);

  const toggle = (key: DraftKey) =>
    setConfirmed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const drafted = (key: DraftKey, label: string, content: ReactNode) => {
    const field = fields[key];
    const isDrafted = initial.drafted.includes(key);
    const isConfirmed = confirmed.has(key);
    return (
      <div
        className={cn(
          "flex flex-col gap-2 border-l-2 pl-3",
          !isDrafted ? "border-transparent" : isConfirmed ? "border-verified" : "border-ai",
        )}
      >
        {content}
        {isDrafted ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Badge status="ai" />
              {field?.sourcePhrase && (
                <span className="text-body-sm text-text-muted">
                  {t('From "{phrase}"', { phrase: field.sourcePhrase })}
                </span>
              )}
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-body-sm font-medium text-ink-navy">
              <input
                type="checkbox"
                checked={isConfirmed}
                onChange={() => toggle(key)}
                className="size-[18px] accent-paper-blue"
              />
              {t("Confirm")}
              <span className="sr-only">{label}</span>
            </label>
          </div>
        ) : (
          field?.missingReason && (
            <p className="flex items-start gap-1.5 text-body-sm text-text-muted">
              <Info aria-hidden size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />
              {t(field.missingReason)}
            </p>
          )
        )}
      </div>
    );
  };

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    saveNeed.mutate(
      { body: { ...toNeedInput(values), source: "paste" } },
      {
        onSuccess: () => router.push(backHref(projectId)),
        onError: (error) => {
          if (!applyServerErrors(error, form.setError))
            setFormError(
              error instanceof ApiError ? error.message : "Something went wrong. Try again.",
            );
        },
      },
    );
  });

  const startDate = fields.startDate;
  const titleLabel = type === "assistant" ? t("Role title") : t("Title");

  return (
    <Card className="flex flex-col gap-6">
      <form
        noValidate
        onSubmit={onSubmit}
        aria-labelledby="drafted-need"
        className="flex flex-col gap-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="drafted-need" className="text-h3">
            {t("Drafted need")}
          </h2>
          <Badge status="ai">{t("Drafted by Gemini")}</Badge>
        </div>

        {missing.length > 0 && (
          <Alert tone="warning" title={t("Some fields are not in the message")}>
            {t("Fill them in below, or add them to the message and draft again.")}
          </Alert>
        )}

        {drafted(
          "type",
          t("Need type"),
          <Field label={t("Need type")} required error={errors.type?.message}>
            <select className={selectClasses} {...register("type")}>
              {needTypes.map((n) => (
                <option key={n.type} value={n.type}>
                  {t(n.label)}
                </option>
              ))}
            </select>
          </Field>,
        )}

        {drafted(
          "title",
          titleLabel,
          <Field label={titleLabel} required error={errors.title?.message}>
            <Input {...register("title")} />
          </Field>,
        )}

        <Field
          label={t("Description (optional)")}
          hint={
            type === "informant"
              ? t("Who you want to interview, for example their role and experience.")
              : undefined
          }
          error={errors.description?.message}
          counter={`${(watch("description") ?? "").length} / 1000`}
        >
          <Textarea rows={3} {...register("description")} />
        </Field>

        {type === "assistant" && (
          <>
            {drafted(
              "creditRoles",
              t("CRediT roles offered"),
              <Controller
                control={control}
                name="creditRoles"
                render={({ field }) => (
                  <fieldset className="flex flex-col gap-1.5">
                    <legend className="mb-1.5 text-body-sm font-medium">
                      {t("CRediT roles offered")}
                    </legend>
                    <div className="flex flex-wrap gap-2">
                      {creditRoles.map((role) => {
                        const on = field.value.includes(role.key);
                        return (
                          <button
                            key={role.key}
                            type="button"
                            aria-pressed={on}
                            onClick={() =>
                              field.onChange(
                                on
                                  ? field.value.filter((k) => k !== role.key)
                                  : [...field.value, role.key],
                              )
                            }
                            className={cn(
                              "relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-body-sm after:absolute after:-inset-y-1.5 after:inset-x-0 after:content-['']",
                              on
                                ? "border-paper-blue bg-blue-50 text-paper-blue"
                                : "border-border bg-surface text-text hover:bg-canvas",
                            )}
                          >
                            {on && <Check aria-hidden size={16} strokeWidth={1.75} />}
                            {t(role.label)}
                          </button>
                        );
                      })}
                    </div>
                    {errors.creditRoles?.message && (
                      <FieldError>{errors.creditRoles.message}</FieldError>
                    )}
                  </fieldset>
                )}
              />,
            )}

            {drafted(
              "skills",
              t("Skills"),
              <Controller
                control={control}
                name="skills"
                render={({ field }) => (
                  <Field
                    label={t("Skills")}
                    required
                    hint={t("Separate skills with a comma or press Enter.")}
                    error={errors.skills?.message}
                  >
                    <SkillsInput
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                    />
                  </Field>
                )}
              />,
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              {drafted(
                "hoursPerWeek",
                t("Hours per week"),
                <Field label={t("Hours per week")} required error={errors.hoursPerWeek?.message}>
                  <Input
                    type="number"
                    min={1}
                    max={40}
                    {...register("hoursPerWeek", { valueAsNumber: true })}
                  />
                </Field>,
              )}
              {drafted(
                "durationWeeks",
                t("Duration (weeks)"),
                <Field label={t("Duration (weeks)")} required error={errors.durationWeeks?.message}>
                  <Input
                    type="number"
                    min={1}
                    max={52}
                    {...register("durationWeeks", { valueAsNumber: true })}
                  />
                </Field>,
              )}
              {drafted(
                "slots",
                t("Slots"),
                <Field label={t("Slots")} required error={errors.slots?.message}>
                  <Input
                    type="number"
                    min={1}
                    max={20}
                    {...register("slots", { valueAsNumber: true })}
                  />
                </Field>,
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {drafted(
                "applyBy",
                t("Apply by"),
                <ApplyByField
                  period={period}
                  error={errors.applyBy?.message}
                  {...register("applyBy")}
                />,
              )}
              <div className="pl-3.5">
                <Field label={t("Where")} required error={errors.workMode?.message}>
                  <select className={selectClasses} {...register("workMode")}>
                    <option value="onsite">{t("Onsite")}</option>
                    <option value="remote">{t("Remote")}</option>
                    <option value="both">{t("Both")}</option>
                  </select>
                </Field>
              </div>
            </div>

            {initial.drafted.includes("startDate") && typeof startDate?.value === "string" && (
              <p className="flex items-start gap-1.5 text-body-sm text-text-muted">
                <Info aria-hidden size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />
                {t(
                  "The message says the work starts on {date}. Add it to the description if students need it.",
                  {
                    date: formatDate(startDate.value),
                  },
                )}
              </p>
            )}
          </>
        )}

        {type === "informant" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {drafted(
                "informantTarget",
                t("Informants needed"),
                <Field
                  label={t("Informants needed")}
                  required
                  error={errors.informantTarget?.message}
                >
                  <Input
                    type="number"
                    min={1}
                    max={500}
                    {...register("informantTarget", { valueAsNumber: true })}
                  />
                </Field>,
              )}
              {drafted(
                "sessionMinutes",
                t("Minutes per session"),
                <Field
                  label={t("Minutes per session")}
                  required
                  error={errors.sessionMinutes?.message}
                >
                  <Input
                    type="number"
                    min={5}
                    max={240}
                    {...register("sessionMinutes", { valueAsNumber: true })}
                  />
                </Field>,
              )}
            </div>
            {drafted(
              "informantMode",
              t("Where"),
              <Field label={t("Where")} required error={errors.informantMode?.message}>
                <select className={selectClasses} {...register("informantMode")}>
                  <option value="online">{t("Online")}</option>
                  <option value="onsite">{t("At campus")}</option>
                  <option value="both">{t("Both")}</option>
                </select>
              </Field>,
            )}
          </>
        )}

        {type === "funds" && (
          <>
            <Alert tone="warning">{t("Simulation: no real money moves")}</Alert>
            <Field label={t("Target (Rp)")} required error={errors.fundsTarget?.message}>
              <Input
                type="number"
                min={10000}
                step={1000}
                {...register("fundsTarget", { valueAsNumber: true })}
              />
            </Field>
          </>
        )}

        {type === "resources" && (
          <div className="grid gap-4 sm:grid-cols-2">
            {drafted(
              "resourceItem",
              t("Item"),
              <Field label={t("Item")} required error={errors.resourceItem?.message}>
                <Input {...register("resourceItem")} />
              </Field>,
            )}
            {drafted(
              "resourceQtyNeeded",
              t("Quantity needed"),
              <Field
                label={t("Quantity needed")}
                required
                error={errors.resourceQtyNeeded?.message}
              >
                <Input
                  type="number"
                  min={1}
                  max={999}
                  {...register("resourceQtyNeeded", { valueAsNumber: true })}
                />
              </Field>,
            )}
          </div>
        )}

        {formError && <Alert tone="error">{t(formError)}</Alert>}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p aria-live="polite" className="text-body-sm text-text-muted">
            {t("{done} of {total} fields confirmed", {
              done: required.length - pending.length,
              total: required.length,
            })}
          </p>
          <Button type="submit" disabled={pending.length > 0} loading={saveNeed.isPending}>
            {t("Publish")}
          </Button>
        </div>
      </form>
    </Card>
  );
}
