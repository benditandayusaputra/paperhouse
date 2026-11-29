"use client";

import { Check, Minus, Plus } from "lucide-react";
import { useId, type ComponentProps } from "react";
import { Controller, type UseFormReturn } from "react-hook-form";
import { creditRoles, NeedTypeChip, needTypes } from "@/components/domain/need-card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldError, RequiredMark } from "@/components/ui/field";
import { controlClasses, Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SkillsInput } from "@/features/onboarding/skills-input";
import { useT } from "@/i18n/i18n";
import { cn } from "@/lib/cn";
import { formatDateRange } from "@/lib/format";
import type { NeedFormValues, ProjectPeriod } from "./schema";

type NumberStepperProps = Omit<ComponentProps<"input">, "value" | "onChange" | "min" | "max"> & {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  suffix?: string;
  decreaseLabel: string;
  increaseLabel: string;
};

function NumberStepper({
  value,
  onChange,
  min,
  max,
  suffix,
  decreaseLabel,
  increaseLabel,
  className,
  ...props
}: NumberStepperProps) {
  const n = Number.isFinite(value) ? value : min;
  return (
    <div
      className={cn(
        "flex h-12 items-center rounded-control border border-border bg-surface md:h-10 has-aria-invalid:border-returned",
        className,
      )}
    >
      <button
        type="button"
        aria-label={decreaseLabel}
        disabled={n <= min}
        onClick={() => onChange(Math.max(min, n - 1))}
        className="flex h-full w-11 cursor-pointer items-center justify-center text-ink-navy hover:bg-blue-50 disabled:opacity-40"
      >
        <Minus aria-hidden size={20} strokeWidth={1.75} />
      </button>
      <span className="flex grow items-center justify-center gap-1">
        <input
          {...props}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={Number.isFinite(value) ? value : ""}
          onChange={(event) => onChange(event.target.valueAsNumber)}
          className="w-10 bg-transparent text-right text-body outline-none md:text-body-sm [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        />
        {suffix && (
          <span aria-hidden className="text-body-sm text-text-muted">
            {suffix}
          </span>
        )}
      </span>
      <button
        type="button"
        aria-label={increaseLabel}
        disabled={n >= max}
        onClick={() => onChange(Math.min(max, n + 1))}
        className="flex h-full w-11 cursor-pointer items-center justify-center text-ink-navy hover:bg-blue-50 disabled:opacity-40"
      >
        <Plus aria-hidden size={20} strokeWidth={1.75} />
      </button>
    </div>
  );
}

const selectClasses = cn(controlClasses, "h-12 md:h-10");
const weeks = Array.from({ length: 52 }, (_, i) => i + 1);

function RadioRow({
  legend,
  options,
  error,
  ...register
}: ReturnType<UseFormReturn<NeedFormValues>["register"]> & {
  legend: string;
  options: { value: string; label: string }[];
  error?: string;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-body-sm font-medium">
        {legend}
        <RequiredMark />
      </legend>
      <div className="flex flex-wrap gap-x-4">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 cursor-pointer items-center gap-2 text-body-sm"
          >
            <input
              type="radio"
              value={option.value}
              {...register}
              className="size-[18px] accent-paper-blue"
            />
            {option.label}
          </label>
        ))}
      </div>
      {error && <FieldError>{error}</FieldError>}
    </fieldset>
  );
}

export function ApplyByField({
  period,
  error,
  ...input
}: ComponentProps<typeof Input> & { period: ProjectPeriod; error?: string }) {
  const t = useT();
  const hint =
    period.startDate && period.endDate
      ? t("Within the project period: {period}", {
          period: formatDateRange(period.startDate, period.endDate),
        })
      : undefined;
  return (
    <Field label={t("Apply by")} required hint={hint} error={error}>
      <Input type="date" {...input} />
    </Field>
  );
}

type NeedFormProps = {
  form: UseFormReturn<NeedFormValues>;
  period: ProjectPeriod;
  editing: boolean;
  saving: boolean;
  formError?: string | null;
  onSubmit: () => void;
  onCancel: () => void;
};

export function NeedForm({
  form,
  period,
  editing,
  saving,
  formError,
  onSubmit,
  onCancel,
}: NeedFormProps) {
  const { register, control, watch, formState } = form;
  const errors = formState.errors;
  const type = watch("type");
  const titleId = useId();
  const t = useT();

  return (
    <Card className="flex flex-col gap-6">
      <form
        noValidate
        onSubmit={onSubmit}
        aria-labelledby={titleId}
        className="flex flex-col gap-6"
      >
        <div className="flex flex-col gap-1">
          <h2 id={titleId} className="text-h3">
            {editing ? t("Edit need") : t("Add a need")}
          </h2>
          <span className="text-body-sm text-text-muted">
            {t("Each need type has its own fields.")}
          </span>
        </div>

        {editing ? (
          <NeedTypeChip type={type} className="self-start" />
        ) : (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-body-sm font-medium">
              {t("Need type")}
              <RequiredMark />
            </legend>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {needTypes.map(({ type: value, label, hint, icon: Icon }) => (
                <label
                  key={value}
                  className={cn(
                    "flex cursor-pointer flex-col gap-2 rounded-card border p-4 transition-colors ease-standard",
                    type === value
                      ? "border-paper-blue bg-blue-50"
                      : "border-border bg-surface hover:bg-canvas",
                  )}
                >
                  <span className="flex items-center justify-between">
                    <Icon aria-hidden size={24} strokeWidth={1.75} className="text-paper-blue" />
                    <input
                      type="radio"
                      value={value}
                      {...register("type")}
                      className="size-[18px] accent-paper-blue"
                    />
                  </span>
                  <span className="text-body-sm font-semibold text-ink-navy">{t(label)}</span>
                  <span className="text-caption text-text-muted">{t(hint)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <Field
          label={type === "assistant" ? t("Role title") : t("Title")}
          required
          error={errors.title?.message}
        >
          <Input {...register("title")} />
        </Field>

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
            <Controller
              control={control}
              name="creditRoles"
              render={({ field }) => (
                <fieldset className="flex flex-col gap-1.5">
                  <legend className="text-body-sm font-medium">
                    {t("CRediT roles offered")}
                    <RequiredMark />
                  </legend>
                  <p className="text-body-sm text-text-muted">
                    {t(
                      "Pick what this person will do. You set the degree (lead, equal, supporting) in the agreement.",
                    )}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-2">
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
            />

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
            />

            <div className="grid gap-4 sm:grid-cols-3">
              <Controller
                control={control}
                name="hoursPerWeek"
                render={({ field }) => (
                  <Field label={t("Hours per week")} required error={errors.hoursPerWeek?.message}>
                    <NumberStepper
                      value={field.value}
                      onChange={field.onChange}
                      min={1}
                      max={40}
                      suffix={t("h")}
                      decreaseLabel={t("Fewer hours")}
                      increaseLabel={t("More hours")}
                    />
                  </Field>
                )}
              />
              <Field label={t("Duration")} required error={errors.durationWeeks?.message}>
                <select
                  className={selectClasses}
                  {...register("durationWeeks", { valueAsNumber: true })}
                >
                  {weeks.map((w) => (
                    <option key={w} value={w}>
                      {w === 1 ? t("{count} week", { count: w }) : t("{count} weeks", { count: w })}
                    </option>
                  ))}
                </select>
              </Field>
              <Controller
                control={control}
                name="slots"
                render={({ field }) => (
                  <Field label={t("Slots")} required error={errors.slots?.message}>
                    <NumberStepper
                      value={field.value}
                      onChange={field.onChange}
                      min={1}
                      max={20}
                      decreaseLabel={t("Fewer slots")}
                      increaseLabel={t("More slots")}
                    />
                  </Field>
                )}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <RadioRow
                legend={t("Where")}
                error={errors.workMode?.message}
                options={[
                  { value: "onsite", label: t("Onsite") },
                  { value: "remote", label: t("Remote") },
                  { value: "both", label: t("Both") },
                ]}
                {...register("workMode")}
              />
              <ApplyByField
                period={period}
                error={errors.applyBy?.message}
                {...register("applyBy")}
              />
            </div>

            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1.5 text-body-sm font-medium">{t("Recognition")}</legend>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-body-sm">
                <input
                  type="checkbox"
                  {...register("recognitionAck")}
                  className="size-[18px] accent-paper-blue"
                />
                {t("Named in acknowledgements")}
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-body-sm">
                <input
                  type="checkbox"
                  {...register("recognitionCert")}
                  className="size-[18px] accent-paper-blue"
                />
                {t("Certificate from the faculty")}
              </label>
              <Field
                label={t("Co-author condition (optional)")}
                hint={t("For example, if the data chapter is published")}
                error={errors.coauthorCondition?.message}
              >
                <Input {...register("coauthorCondition")} />
              </Field>
            </fieldset>
          </>
        )}

        {type === "informant" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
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
              </Field>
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
              </Field>
            </div>
            <RadioRow
              legend={t("Where")}
              error={errors.informantMode?.message}
              options={[
                { value: "online", label: t("Online") },
                { value: "onsite", label: t("At campus") },
                { value: "both", label: t("Both") },
              ]}
              {...register("informantMode")}
            />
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
            <Field label={t("Item")} required error={errors.resourceItem?.message}>
              <Input {...register("resourceItem")} />
            </Field>
            <Field label={t("Quantity needed")} required error={errors.resourceQtyNeeded?.message}>
              <Input
                type="number"
                min={1}
                max={999}
                {...register("resourceQtyNeeded", { valueAsNumber: true })}
              />
            </Field>
          </div>
        )}

        {formError && <Alert tone="error">{t(formError)}</Alert>}

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="tertiary" onClick={onCancel}>
            {t("Cancel")}
          </Button>
          <Button type="submit" variant="secondary" loading={saving}>
            {!saving && <Check aria-hidden size={20} strokeWidth={1.75} />}
            {t("Save need")}
          </Button>
        </div>
      </form>
    </Card>
  );
}
