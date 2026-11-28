"use client";

import { Check, FilePen, Send, Trash2 } from "lucide-react";
import { useParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Controller, useFieldArray, useForm, useWatch, type Control } from "react-hook-form";
import { AgreementDocument } from "@/components/domain/agreement-document";
import { DegreeDot } from "@/components/domain/credit-role-chip";
import { creditRoleKeys, degreeKeys, degreeLabels, roleLabel } from "@/components/domain/credit";
import { HoursStepper } from "@/components/domain/hours-stepper";
import { MockDataLabel, PrototypeLink } from "@/components/domain/prototype";
import { VersionHistory } from "@/components/domain/version-history";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldError } from "@/components/ui/field";
import { controlClasses, Input } from "@/components/ui/input";
import { AgreementGate } from "@/features/agreements/agreement-gate";
import { AgreementStatusBadge } from "@/features/agreements/agreement-list";
import {
  useSaveDraft,
  useSendAgreement,
  type Agreement,
  type AgreementVersion,
} from "@/features/agreements/queries";
import {
  agreementDraftSchema,
  toDraftInput,
  toDraftValues,
  weekCount,
  type AgreementDraftValues,
} from "@/features/agreements/schema";
import { useT } from "@/i18n/i18n";
import { cn } from "@/lib/cn";
import { applyServerErrors, zodResolver } from "@/lib/forms";

export function AgreementBuilder() {
  const { id } = useParams<{ id: string }>();
  return (
    <AgreementGate agreementId={id} backHref="/owner/agreements">
      {(agreement) => <Builder agreement={agreement} />}
    </AgreementGate>
  );
}

function Header({ agreement, badge }: { agreement: Agreement; badge: ReactNode }) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex flex-col gap-1">
        <MockDataLabel className="self-start" />
        <span className="text-body-sm text-text-muted">
          {agreement.student.name}
          {agreement.needTitle && ` · ${agreement.needTitle}`}
        </span>
        <h1 className="text-h1">{t("Research Agreement")}</h1>
      </div>
      {badge}
    </div>
  );
}

function History({ agreement }: { agreement: Agreement }) {
  const t = useT();
  return (
    <Card variant="flat" className="flex flex-col gap-3">
      <h2 className="text-h3">{t("Version history")}</h2>
      <VersionHistory
        versions={agreement.versions}
        viewer="owner"
        names={{ owner: agreement.owner.name, student: agreement.student.name }}
      />
    </Card>
  );
}

function Builder({ agreement }: { agreement: Agreement }) {
  const t = useT();
  const [latest] = agreement.versions;
  const [amending, setAmending] = useState(false);
  const editable =
    latest.status === "draft" ||
    latest.status === "change_requested" ||
    (amending && latest.status === "approved");
  if (editable) return <DraftForm key={latest.versionNo} agreement={agreement} />;
  return (
    <div className="flex flex-col gap-6">
      <Header agreement={agreement} badge={<AgreementStatusBadge status={agreement.status} />} />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          {latest.status === "sent" ? (
            <Alert
              tone="success"
              title={t("Version {version} sent to {name}", {
                version: latest.versionNo,
                name: agreement.student.name,
              })}
            >
              {t("{name} gets a notification and approves or requests a change.", {
                name: agreement.student.name.split(" ")[0],
              })}
            </Alert>
          ) : (
            <Alert
              tone="success"
              title={t("Both sides approved version {version}", { version: latest.versionNo })}
              action={
                <Button variant="secondary" size="sm" onClick={() => setAmending(true)}>
                  <FilePen aria-hidden size={16} strokeWidth={1.75} />
                  {t("Draft version {version}", { version: latest.versionNo + 1 })}
                </Button>
              }
            >
              {t(
                "The agreement is active and signed by PaperHouse. Version {version} stays in force until both sides approve a new version.",
                { version: latest.versionNo },
              )}
            </Alert>
          )}
          {latest.status === "sent" && (
            <PrototypeLink persona="student" href={`/student/agreements/${agreement.id}`}>
              {t("Prototype: continue as student")}
            </PrototypeLink>
          )}
          <History agreement={agreement} />
        </div>
        <AgreementDocument
          agreement={agreement}
          version={latest}
          previous={agreement.versions[1]}
        />
      </div>
    </div>
  );
}

const steps = ["Roles with degree", "Hours and period", "Recognition", "Review"];

function Stepper() {
  const t = useT();
  return (
    <ol aria-label={t("Steps")} className="flex flex-wrap items-center gap-2">
      {steps.map((label, index) => {
        const current = index === steps.length - 1;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              aria-hidden
              className={cn(
                "flex size-7 items-center justify-center rounded-full text-caption",
                current
                  ? "border-2 border-paper-blue text-paper-blue"
                  : "bg-paper-blue text-on-accent",
              )}
            >
              {current ? index + 1 : <Check size={16} strokeWidth={2} />}
            </span>
            <span
              aria-current={current ? "step" : undefined}
              className={cn(
                "text-body-sm",
                current ? "font-semibold text-ink-navy" : "text-text-muted",
              )}
            >
              {t(label)}
              <span className="sr-only">{current ? t(", current step") : t(", done")}</span>
            </span>
            {!current && <span aria-hidden className="hidden h-0.5 w-8 bg-paper-blue sm:block" />}
          </li>
        );
      })}
    </ol>
  );
}

function previewVersion(
  base: AgreementVersion,
  versionNo: number,
  values: AgreementDraftValues,
): AgreementVersion {
  const input = toDraftInput(values);
  return {
    ...base,
    ...input,
    versionNo,
    status: "draft",
    weekCount: weekCount(values.startDate, values.endDate),
    recognition: input.recognition,
  };
}

function DegreeChoice({
  control,
  index,
  role,
}: {
  control: Control<AgreementDraftValues>;
  index: number;
  role: string;
}) {
  const t = useT();
  return (
    <Controller
      control={control}
      name={`roles.${index}.degree`}
      render={({ field }) => (
        <fieldset className="flex rounded-control border border-border p-0.5">
          <legend className="sr-only">{t("Degree for {role}", { role })}</legend>
          {degreeKeys.map((degree) => (
            <label
              key={degree}
              className={cn(
                "flex h-11 cursor-pointer items-center gap-2 rounded-control px-3 text-body-sm has-focus-visible:outline-2 has-focus-visible:outline-paper-blue md:h-8",
                field.value === degree ? "bg-blue-50 font-medium text-paper-blue" : "text-text",
              )}
            >
              <input
                type="radio"
                className="sr-only"
                name={field.name}
                value={degree}
                checked={field.value === degree}
                onChange={() => field.onChange(degree)}
              />
              <DegreeDot degree={degree} />
              {t(degreeLabels[degree])}
            </label>
          ))}
        </fieldset>
      )}
    />
  );
}

function DraftForm({ agreement }: { agreement: Agreement }) {
  const t = useT();
  const [latest, previous] = agreement.versions;
  const isDraft = latest.status === "draft";
  const versionNo = isDraft ? latest.versionNo : latest.versionNo + 1;
  const compareTo = isDraft ? previous : latest;
  const saveDraft = useSaveDraft(agreement.id);
  const send = useSendAgreement(agreement.id);
  const [saved, setSaved] = useState(false);
  const form = useForm<AgreementDraftValues>({
    resolver: zodResolver(agreementDraftSchema),
    defaultValues: toDraftValues(latest),
  });
  const { control, register, handleSubmit, setError, formState } = form;
  const roles = useFieldArray({ control, name: "roles" });
  const values = useWatch({ control }) as AgreementDraftValues;
  const used = new Set(values.roles?.map((r) => r.role));
  const available = creditRoleKeys.filter((key) => !used.has(key));
  const errors = formState.errors;
  const failure = saveDraft.error ?? send.error;

  const save = handleSubmit(async (data) => {
    setSaved(false);
    try {
      await saveDraft.mutateAsync(toDraftInput(data));
      setSaved(true);
    } catch (error) {
      applyServerErrors(error, setError);
    }
  });

  const submit = handleSubmit(async (data) => {
    try {
      const updated = await saveDraft.mutateAsync(toDraftInput(data));
      await send.mutateAsync(updated.versions[0].versionNo);
      window.scrollTo({ top: 0 });
    } catch (error) {
      applyServerErrors(error, setError);
    }
  });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <Header
        agreement={agreement}
        badge={
          <Badge status="draft">{t("Draft of version {version}", { version: versionNo })}</Badge>
        }
      />
      <Stepper />
      {latest.status === "change_requested" && latest.changeNote && (
        <Alert
          tone="warning"
          title={t("{name} requested a change", { name: agreement.student.name })}
        >
          &ldquo;{latest.changeNote}&rdquo;{" "}
          {t("Edit the terms below and send version {version}.", { version: versionNo })}
        </Alert>
      )}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-4">
            <h2 className="text-h3">{t("1. Roles with degree")}</h2>
            {roles.fields.map((item, index) => {
              const label = t(roleLabel(item.role));
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 rounded-control border border-border p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-body-sm font-semibold">{label}</span>
                    <div className="flex items-center gap-1">
                      <DegreeChoice control={control} index={index} role={label} />
                      <Button
                        variant="tertiary"
                        size="sm"
                        aria-label={t("Remove {name}", { name: label })}
                        disabled={roles.fields.length === 1}
                        onClick={() => roles.remove(index)}
                      >
                        <Trash2 aria-hidden size={16} strokeWidth={1.75} />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
            {errors.roles?.root?.message && <FieldError>{errors.roles.root.message}</FieldError>}
            {errors.roles?.message && <FieldError>{errors.roles.message}</FieldError>}
            {roles.fields.length < 5 && (
              <Field label={t("Add role")}>
                <select
                  value=""
                  onChange={(e) => {
                    const role = e.target.value as AgreementDraftValues["roles"][number]["role"];
                    if (role) roles.append({ role, degree: "supporting" });
                  }}
                  className={cn(controlClasses, "h-12 md:h-10")}
                >
                  <option value="">{t("Choose a CRediT role")}</option>
                  {available.map((key) => (
                    <option key={key} value={key}>
                      {t(roleLabel(key))}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </Card>

          <Card className="flex flex-col gap-4">
            <h2 className="text-h3">{t("2. Hours and period")}</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field
                label={t("Hours per week")}
                required
                hint={
                  compareTo
                    ? t("Was {hours} h in v{version}", {
                        hours: compareTo.hoursPerWeek,
                        version: compareTo.versionNo,
                      })
                    : undefined
                }
                error={errors.hoursPerWeek?.message}
              >
                <HoursStepper
                  min={1}
                  max={40}
                  value={values.hoursPerWeek}
                  onValueChange={(hours) =>
                    form.setValue("hoursPerWeek", hours, { shouldValidate: formState.isSubmitted })
                  }
                />
              </Field>
              <Field label={t("Start")} required error={errors.startDate?.message}>
                <Input type="date" {...register("startDate")} />
              </Field>
              <Field label={t("End")} required error={errors.endDate?.message}>
                <Input type="date" {...register("endDate")} />
              </Field>
            </div>
          </Card>

          <Card className="flex flex-col gap-3">
            <h2 className="text-h3">{t("3. Recognition")}</h2>
            {(
              [
                ["acknowledgement", t("Named in acknowledgements")],
                ["coauthor", t("Co-author {condition}", { condition: values.coauthorCondition })],
                ["certificate", t("Certificate from the faculty")],
              ] as const
            ).map(([name, label]) => (
              <label
                key={name}
                className="flex min-h-11 cursor-pointer items-center gap-3 text-body-sm"
              >
                <input type="checkbox" {...register(name)} className="size-5 accent-paper-blue" />
                {label}
              </label>
            ))}
          </Card>

          <History agreement={agreement} />
        </div>

        <div className="flex flex-col gap-3 lg:sticky lg:top-24">
          <span className="text-overline text-text-muted">{t("Live document preview")}</span>
          <AgreementDocument
            agreement={agreement}
            version={previewVersion(latest, versionNo, values)}
            previous={compareTo}
          />
          <Card className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-body-sm text-text-muted">
                {t("{name} gets a notification and approves or requests a change.", {
                  name: agreement.student.name.split(" ")[0],
                })}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="tertiary"
                  onClick={save}
                  loading={saveDraft.isPending && !send.isPending}
                >
                  {t("Save draft")}
                </Button>
                <Button type="submit" loading={send.isPending}>
                  <Send aria-hidden size={20} strokeWidth={1.75} />
                  {t("Send for approval")}
                </Button>
              </div>
            </div>
            <p aria-live="polite" className="text-body-sm text-verified empty:hidden">
              {saved && !saveDraft.isPending ? t("Draft saved.") : ""}
            </p>
            {failure && !Object.keys(errors).length && (
              <FieldError>{failure.message || t("Could not submit. Try again.")}</FieldError>
            )}
          </Card>
        </div>
      </div>
    </form>
  );
}
