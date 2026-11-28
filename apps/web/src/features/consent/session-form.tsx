"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, FieldError } from "@/components/ui/field";
import { controlClasses, Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/i18n/i18n";
import { ApiError } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { applyServerErrors, zodResolver } from "@/lib/forms";
import { useSaveSession } from "./queries";
import {
  emptySession,
  sessionSchema,
  sessionValues,
  toSessionInput,
  type InformantSession,
  type SessionValues,
} from "./schema";

const modes = [
  { value: "onsite", label: "Onsite" },
  { value: "online", label: "Online" },
] as const;

export function SessionForm({
  projectId,
  needs,
  session,
  onDone,
}: {
  projectId: string;
  needs: { id: string; title: string }[];
  session?: InformantSession;
  onDone: () => void;
}) {
  const t = useT();
  const save = useSaveSession(projectId);
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, control, setError, formState } = useForm<SessionValues>({
    resolver: zodResolver(sessionSchema),
    defaultValues: session ? sessionValues(session) : emptySession(needs[0]?.id ?? ""),
  });
  const errors = formState.errors;
  const online = useWatch({ control, name: "mode" }) === "online";

  const submit = handleSubmit((values) => {
    setFormError(null);
    save.mutate(
      { sessionId: session?.id, body: toSessionInput(values, session?.status) },
      {
        onSuccess: onDone,
        onError: (error) => {
          if (!applyServerErrors(error, setError))
            setFormError(
              error instanceof ApiError ? error.message : "Something went wrong. Try again.",
            );
        },
      },
    );
  });

  const title = session ? t("Edit session") : t("New session");
  return (
    <section
      aria-labelledby="session-form"
      className="flex flex-col gap-4 rounded-card bg-surface p-6 shadow-card"
    >
      <h2 id="session-form" className="text-h3">
        {title}
      </h2>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2">
          {!session && (
            <Field label={t("Informant need")} required error={errors.needId?.message}>
              <select className={cn(controlClasses, "h-12 md:h-10")} {...register("needId")}>
                {needs.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label={t("Topic")} required error={errors.topic?.message}>
            <Input {...register("topic")} />
          </Field>
        </div>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-body-sm font-medium">{t("Where")}</legend>
          <div className="flex flex-wrap gap-x-4">
            {modes.map((m) => (
              <label
                key={m.value}
                className="flex min-h-11 cursor-pointer items-center gap-2 text-body-sm"
              >
                <input
                  type="radio"
                  value={m.value}
                  {...register("mode")}
                  className="size-[18px] accent-paper-blue"
                />
                {t(m.label)}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label={online ? t("Place (optional)") : t("Place")}
            required={!online}
            hint="Shown to informants only after they agree."
            error={errors.place?.message}
          >
            <Input {...register("place")} />
          </Field>
          {online && (
            <Field
              label={t("Meeting link")}
              required
              hint="Starts with https://. Shown only after they agree."
              error={errors.onlineLink?.message}
            >
              <Input type="url" inputMode="url" autoCapitalize="none" {...register("onlineLink")} />
            </Field>
          )}
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label={t("Starts (WIB)")} required error={errors.startsAt?.message}>
            <Input type="datetime-local" {...register("startsAt")} />
          </Field>
          <Field label={t("Ends (WIB)")} required error={errors.endsAt?.message}>
            <Input type="datetime-local" {...register("endsAt")} />
          </Field>
          <Field label={t("Slots")} required error={errors.slots?.message}>
            <Input type="number" min={1} max={50} {...register("slots", { valueAsNumber: true })} />
          </Field>
        </div>
        <h3 className="pt-2 text-body font-semibold text-ink-navy">{t("Consent text")}</h3>
        <p className="-mt-2 text-body-sm text-text-muted">
          {t("Informants read this before they agree. Write it in the language they use.")}
        </p>
        <Field label={t("Why we are asking")} required error={errors.consent?.why?.message}>
          <Textarea rows={3} {...register("consent.why")} />
        </Field>
        <Field label={t("What we record")} required error={errors.consent?.whatWeRecord?.message}>
          <Textarea rows={3} {...register("consent.whatWeRecord")} />
        </Field>
        <Field label={t("How long we keep it")} required error={errors.consent?.retention?.message}>
          <Textarea rows={3} {...register("consent.retention")} />
        </Field>
        <Field label={t("Your rights")} required error={errors.consent?.rights?.message}>
          <Textarea rows={3} {...register("consent.rights")} />
        </Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label={t("Consent version")}
            required
            hint="Change it when you edit the text, for example v1.2."
            error={errors.consent?.version?.message}
          >
            <Input {...register("consent.version")} className="font-mono" />
          </Field>
          <Field
            label={t("Keep records until")}
            required
            error={errors.consent?.retainUntil?.message}
          >
            <Input type="date" {...register("consent.retainUntil")} />
          </Field>
        </div>
        {formError && <FieldError>{formError}</FieldError>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="tertiary" onClick={onDone}>
            {t("Cancel")}
          </Button>
          <Button type="submit" loading={save.isPending}>
            {t("Save session")}
          </Button>
        </div>
      </form>
    </section>
  );
}
