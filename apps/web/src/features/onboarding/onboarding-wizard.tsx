"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
  Check,
  Globe,
  GraduationCap,
  Lock,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Controller, useForm, type FieldErrors } from "react-hook-form";
import { BrandMark } from "@/components/layout/brand";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { Field, FieldError, RequiredMark } from "@/components/ui/field";
import { controlClasses, Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useMe, useReference } from "@/features/me/queries";
import { useT } from "@/i18n/i18n";
import { api } from "@/lib/api/client";
import { ApiError, errorCode, unwrap } from "@/lib/api/errors";
import type { Me } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { applyServerErrors, zodResolver } from "@/lib/forms";
import {
  homeFor,
  onboardingSchema,
  stepFields,
  stepOf,
  toOnboardingInput,
  type OnboardingValues,
} from "./schema";
import { SkillsInput } from "./skills-input";
import { Stepper } from "./stepper";

const roles: { value: OnboardingValues["role"]; label: string; text: string; icon: LucideIcon }[] =
  [
    {
      value: "student",
      label: "Student",
      text: "Find research roles, log your work, share a verified portfolio.",
      icon: GraduationCap,
    },
    {
      value: "owner",
      label: "Project owner",
      text: "Lecturer or student research lead. Post needs, choose applicants, verify logs.",
      icon: BriefcaseBusiness,
    },
    {
      value: "both",
      label: "Both",
      text: "For example, a student who leads their own project and assists on another.",
      icon: Users,
    },
  ];

const semesters = Array.from({ length: 14 }, (_, i) => String(i + 1));

function parseStep(value: string | null): 1 | 2 | 3 {
  const n = Number(value);
  return n === 2 || n === 3 ? n : 1;
}

function Shell({ step, children }: { step?: number; children: React.ReactNode }) {
  const t = useT();
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="h-bar border-b border-border bg-surface">
        <div className="mx-auto flex h-full max-w-content items-center justify-between px-4 md:px-6">
          <span className="flex items-center gap-2 text-h3 text-ink-navy">
            <BrandMark />
            PaperHouse
          </span>
          {step && (
            <span className="text-body-sm text-text-muted">{t("Step {step} of 3", { step })}</span>
          )}
        </div>
      </header>
      <main id="main" className="mx-auto flex w-full max-w-[720px] flex-col gap-6 px-4 pt-10 pb-16">
        {children}
      </main>
    </div>
  );
}

export function OnboardingWizard() {
  const t = useT();
  const step = parseStep(useSearchParams().get("step"));
  const router = useRouter();
  const me = useMe();
  const unauthenticated = me.error instanceof ApiError && me.error.status === 401;

  useEffect(() => {
    if (unauthenticated) router.replace("/signin?returnTo=%2Fonboarding");
    else if (me.data?.onboardedAt) router.replace(homeFor(me.data));
  }, [unauthenticated, me.data, router]);

  if (me.isError && !unauthenticated) {
    return (
      <Shell>
        <ErrorState
          title={t("We could not load your account")}
          description={t("Check your connection and try again.")}
          code={errorCode("APP", me.error)}
          action={<Button onClick={() => me.refetch()}>{t("Try again")}</Button>}
        />
      </Shell>
    );
  }

  if (!me.data || me.data.onboardedAt) {
    return (
      <Shell>
        <div
          role="status"
          aria-busy="true"
          aria-label={t("Loading your profile")}
          className="flex flex-col gap-4"
        >
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-64 w-full rounded-card" />
        </div>
      </Shell>
    );
  }

  return <OnboardingForm me={me.data} step={step} />;
}

function OnboardingForm({ me, step }: { me: Me; step: 1 | 2 | 3 }) {
  const t = useT();
  const router = useRouter();
  const queryClient = useQueryClient();
  const programs = useReference("/reference/programs");
  const skills = useReference("/reference/skills");
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<OnboardingValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      role: "student",
      name: me.name,
      title: me.title ?? "",
      program: me.program ?? "",
      semester: me.semester ? String(me.semester) : "",
      bio: me.bio ?? "",
      skills: me.skills,
      signingAcknowledged: false,
    },
  });
  const { register, control, formState, watch, trigger, handleSubmit, setError } = form;
  const errors = formState.errors;
  const role = watch("role");
  const bio = watch("bio") ?? "";
  const isStudent = role !== "owner";

  const goTo = (n: number) => router.push(`/onboarding?step=${n}`);

  const finish = useMutation({
    mutationFn: async (values: OnboardingValues) =>
      unwrap(await api.POST("/me/onboarding", { body: toOnboardingInput(values) })).data,
    onSuccess: (data) => {
      queryClient.setQueryData(["me"], data);
      router.replace(homeFor(data));
    },
    onError: (error) => {
      if (applyServerErrors(error, setError)) {
        const first = Object.keys((error as ApiError).fields)[0];
        if (first && stepOf(first) !== step) goTo(stepOf(first));
        return;
      }
      setFormError(error instanceof ApiError ? error.message : "Something went wrong. Try again.");
    },
  });

  const next = async () => {
    if (await trigger(stepFields[step as 1 | 2])) goTo(step + 1);
  };

  const onInvalid = (invalid: FieldErrors<OnboardingValues>) => {
    const first = Object.keys(invalid)[0];
    if (first && stepOf(first) !== step) goTo(stepOf(first));
  };

  return (
    <Shell step={step}>
      <Stepper steps={[t("Choose role"), t("Profile"), t("Privacy")]} current={step} />
      <form
        noValidate
        onSubmit={handleSubmit((values) => {
          setFormError(null);
          finish.mutate(values);
        }, onInvalid)}
        className="flex flex-col gap-6"
      >
        {step === 1 && (
          <Card className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h1 className="text-h2">{t("How will you use PaperHouse?")}</h1>
              <p className="text-body-sm text-text-muted">
                {t("You can switch roles any time from the sidebar. One account can be both.")}
              </p>
            </div>
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-3 text-body-sm font-medium">
                {t("Role")}
                <RequiredMark />
              </legend>
              {roles.map(({ value, label, text, icon: Icon }) => (
                <label
                  key={value}
                  className={cn(
                    "flex cursor-pointer items-start gap-4 rounded-card border p-4 transition-colors ease-standard",
                    role === value
                      ? "border-paper-blue bg-blue-50"
                      : "border-border bg-surface hover:bg-canvas",
                  )}
                >
                  <input
                    type="radio"
                    value={value}
                    {...register("role")}
                    className="mt-1 size-[18px] shrink-0 accent-paper-blue"
                  />
                  <Icon
                    aria-hidden
                    size={24}
                    strokeWidth={1.75}
                    className="shrink-0 text-paper-blue"
                  />
                  <span className="flex flex-col">
                    <span className="text-body font-semibold text-ink-navy">{t(label)}</span>
                    <span className="text-body-sm text-text-muted">{t(text)}</span>
                  </span>
                </label>
              ))}
              {errors.role?.message && <FieldError>{errors.role.message}</FieldError>}
            </fieldset>
          </Card>
        )}

        {step === 2 && (
          <Card className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h1 className="text-h2">{t("Your profile")}</h1>
              <p className="text-body-sm text-text-muted">
                {t("Owners see this when you apply. You can edit it later.")}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={t("Full name")}
                required
                hint="From your Google account"
                error={errors.name?.message}
              >
                <Input autoComplete="name" {...register("name")} />
              </Field>
              <Field label={t("Campus email")}>
                <Input disabled value={me.email} readOnly />
              </Field>
              {isStudent && (
                <>
                  <Field label={t("Study program")} error={errors.program?.message}>
                    <Input list="onboarding-programs" {...register("program")} />
                  </Field>
                  <datalist id="onboarding-programs">
                    {programs.data?.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                  <Field label={t("Semester")} error={errors.semester?.message}>
                    <select
                      className={cn(controlClasses, "h-12 md:h-10")}
                      {...register("semester")}
                    >
                      <option value="">{t("Choose a semester")}</option>
                      {semesters.map((s) => (
                        <option key={s} value={s}>
                          Semester {s}
                        </option>
                      ))}
                    </select>
                  </Field>
                </>
              )}
              {role !== "student" && (
                <Field
                  label={t("Job title")}
                  hint="For example, Lecturer in Information Systems"
                  error={errors.title?.message}
                  className="sm:col-span-2"
                >
                  <Input {...register("title")} />
                </Field>
              )}
            </div>
            {isStudent && (
              <Controller
                control={control}
                name="skills"
                render={({ field }) => (
                  <Field
                    label={t("Skills")}
                    hint={`${t("Separate skills with a comma or press Enter.")} ${t("We use skills to match you with needs. Add up to 12.")}`}
                    error={errors.skills?.message}
                  >
                    <SkillsInput
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      suggestions={skills.data}
                    />
                  </Field>
                )}
              />
            )}
            <Field
              label={t("Short bio (optional)")}
              error={errors.bio?.message}
              counter={`${bio.length} / 280`}
            >
              <Textarea rows={3} {...register("bio")} />
            </Field>
          </Card>
        )}

        {step === 3 && (
          <Card className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h1 className="text-h2">{t("Privacy")}</h1>
              <p className="text-body-sm text-text-muted">
                {t(
                  "Your portfolio is private by default. Nothing becomes public until you share a link.",
                )}
              </p>
            </div>
            <div className="flex items-center justify-between gap-4 rounded-card border border-border p-4">
              <span className="flex flex-col">
                <span id="public-portfolio" className="text-body font-semibold text-ink-navy">
                  {t("Public portfolio")}
                </span>
                <span className="text-body-sm text-text-muted">
                  {t("Off. You can turn it on from Portfolio when you have verified entries.")}
                </span>
              </span>
              <span
                role="switch"
                aria-checked="false"
                aria-disabled="true"
                aria-labelledby="public-portfolio"
                className="flex h-6 w-10 shrink-0 items-center rounded-full bg-border p-0.5"
              >
                <span className="size-5 rounded-full bg-surface shadow-card" />
              </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2 rounded-card border border-verified-bg bg-verified-bg p-4">
                <span className="flex items-center gap-2 text-body-sm font-semibold text-verified">
                  <Globe aria-hidden size={20} strokeWidth={1.75} />
                  {t("Public when you share")}
                </span>
                <ul className="flex list-disc flex-col gap-1 pl-5 text-body-sm">
                  <li>{t("Name, program and semester")}</li>
                  <li>{t("Verified entries you choose")}</li>
                  <li>{t("CRediT roles and hours")}</li>
                  <li>{t("The verifying lecturer")}</li>
                </ul>
              </div>
              <div className="flex flex-col gap-2 rounded-card border border-border bg-draft-bg p-4">
                <span className="flex items-center gap-2 text-body-sm font-semibold">
                  <Lock aria-hidden size={20} strokeWidth={1.75} />
                  {t("Never public")}
                </span>
                <ul className="flex list-disc flex-col gap-1 pl-5 text-body-sm">
                  <li>{t("Email and Google account")}</li>
                  <li>{t("Motivation letters and CV")}</li>
                  <li>{t("Pending or returned entries")}</li>
                  <li>{t("Informant consent records")}</li>
                </ul>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="flex min-h-11 cursor-pointer items-start gap-3 text-body-sm">
                <input
                  type="checkbox"
                  {...register("signingAcknowledged")}
                  aria-invalid={errors.signingAcknowledged ? true : undefined}
                  aria-describedby={errors.signingAcknowledged ? "ack-error" : undefined}
                  aria-required
                  className="mt-0.5 size-[18px] shrink-0 accent-paper-blue"
                />
                <span>
                  {t(
                    "I understand that verified entries are signed, and later edits show as a new version.",
                  )}
                  <RequiredMark />
                </span>
              </label>
              {errors.signingAcknowledged?.message && (
                <FieldError id="ack-error">{errors.signingAcknowledged.message}</FieldError>
              )}
            </div>
          </Card>
        )}

        {formError && <Alert tone="error">{t(formError)}</Alert>}

        <div className="flex items-center justify-between gap-3">
          {step > 1 ? (
            <Button variant="tertiary" onClick={() => goTo(step - 1)}>
              <ArrowLeft aria-hidden size={20} strokeWidth={1.75} />
              {t("Back")}
            </Button>
          ) : (
            <span />
          )}
          {step < 3 ? (
            <Button onClick={next}>
              {t("Continue")}
              <ArrowRight aria-hidden size={20} strokeWidth={1.75} />
            </Button>
          ) : (
            <Button type="submit" loading={finish.isPending}>
              {!finish.isPending && <Check aria-hidden size={20} strokeWidth={1.75} />}
              {t("Finish setup")}
            </Button>
          )}
        </div>
      </form>
    </Shell>
  );
}
