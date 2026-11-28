"use client";

import { Camera, LogOut, Mail, ShieldCheck, Trash2 } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Tabs } from "radix-ui";
import { useId, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ConfirmDialog } from "@/components/domain/confirm-dialog";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Field, FieldError } from "@/components/ui/field";
import { controlClasses, Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  useLogoutAll,
  useMe,
  useRemoveAvatar,
  useReference,
  useRequestDeletion,
  useSetAvatar,
  useUpdatePrivacy,
  useUpdateProfile,
} from "@/features/me/queries";
import { skillsSchema } from "@/features/onboarding/schema";
import { SkillsInput } from "@/features/onboarding/skills-input";
import { ApiError, errorCode } from "@/lib/api/errors";
import type { Me } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { applyServerErrors, zodResolver } from "@/lib/forms";
import { useT, type T } from "@/i18n/i18n";

const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Enter a name between 2 and 80 characters.")
    .max(80, "Enter a name between 2 and 80 characters."),
  title: z.string().trim().max(80, "Use 80 characters or fewer."),
  program: z.string().trim().max(80, "Use 80 characters or fewer."),
  semester: z.string(),
  bio: z.string().trim().max(280, "Use 280 characters or fewer."),
});

type ProfileValues = z.output<typeof profileSchema>;

const skillList = skillsSchema(0, 12, "Add up to 12 skills.");

const semesters = Array.from({ length: 14 }, (_, i) => String(i + 1));

const sectionClasses = "flex flex-col gap-4 rounded-card bg-surface p-6 shadow-card";

const sections = [
  { id: "profile", label: "Profile" },
  { id: "skills", label: "Skills" },
  { id: "privacy", label: "Privacy" },
  { id: "account", label: "Account" },
];

function failure(t: T, error: unknown) {
  return error instanceof ApiError ? t(error.message) : t("Something went wrong. Try again.");
}

function defaults(me: Me): ProfileValues {
  return {
    name: me.name,
    title: me.title ?? "",
    program: me.program ?? "",
    semester: me.semester ? String(me.semester) : "",
    bio: me.bio ?? "",
  };
}

function roleLine(t: T, me: Me) {
  if (me.capabilities.student && me.program) return `${t("Student")} · ${me.program}`;
  if (me.title) return me.title;
  return me.capabilities.student ? t("Student") : t("Project owner");
}

export function ProfileSettings() {
  const t = useT();
  const me = useMe();
  if (me.isPending) return <PageSkeleton label={t("Loading your profile")} />;
  if (me.isError) {
    return (
      <ErrorState
        title={t("We could not load your profile")}
        description={t("Check your connection and try again.")}
        code={errorCode("PRF", me.error)}
        action={
          <Button variant="secondary" size="sm" onClick={() => me.refetch()}>
            {t("Try again")}
          </Button>
        }
      />
    );
  }
  return <Settings me={me.data} />;
}

function Settings({ me }: { me: Me }) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const isStudent = me.capabilities.student;
  const shown = sections.filter((s) => s.id !== "skills" || isStudent);
  const requested = useSearchParams().get("tab");
  const current = shown.some((s) => s.id === requested) ? requested! : "profile";

  return (
    <div className="flex max-w-[960px] flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 md:text-h1">{t("Profile and settings")}</h1>
        <span className="text-text-muted">{t("Owners see your profile when you apply.")}</span>
      </div>
      <Tabs.Root
        value={current}
        onValueChange={(tab) =>
          router.replace(tab === "profile" ? pathname : `${pathname}?tab=${tab}`, { scroll: false })
        }
        className="flex flex-col gap-6"
      >
        <Tabs.List
          aria-label={t("Sections")}
          className="-mx-4 flex gap-1 overflow-x-auto border-b border-border px-4 md:mx-0 md:px-0"
        >
          {shown.map((s) => (
            <Tabs.Trigger
              key={s.id}
              value={s.id}
              className="-mb-px flex h-11 shrink-0 cursor-pointer items-center border-b-2 border-transparent px-3 text-body-sm font-medium whitespace-nowrap text-text-muted hover:text-ink-navy data-[state=active]:border-paper-blue data-[state=active]:text-paper-blue"
            >
              {t(s.label)}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="profile">
          <ProfileCard me={me} />
        </Tabs.Content>
        {isStudent && (
          <Tabs.Content value="skills">
            <SkillsCard me={me} />
          </Tabs.Content>
        )}
        <Tabs.Content value="privacy">
          <PrivacyCard me={me} />
        </Tabs.Content>
        <Tabs.Content value="account" className="flex flex-col gap-6">
          <AccountCard me={me} />
          <DeleteCard />
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}

function Section({
  id,
  title,
  children,
  className,
}: {
  id: string;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn(sectionClasses, className)}>
      <h2 id={`${id}-title`} className="text-h3">
        {title}
      </h2>
      {children}
    </section>
  );
}

function ProfileCard({ me }: { me: Me }) {
  const t = useT();
  const programs = useReference("/reference/programs");
  const update = useUpdateProfile();
  const [saved, setSaved] = useState(false);
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: defaults(me),
  });
  const { register, handleSubmit, reset, watch, setError, formState } = form;
  const errors = formState.errors;
  const bio = watch("bio") ?? "";
  const isStudent = me.capabilities.student;
  const isOwner = me.capabilities.owner;

  const submit = handleSubmit((values) => {
    setSaved(false);
    update.mutate(
      {
        name: values.name,
        bio: values.bio,
        ...(isOwner ? { title: values.title } : {}),
        ...(isStudent
          ? {
              program: values.program,
              ...(values.semester ? { semester: Number(values.semester) } : {}),
            }
          : {}),
      },
      {
        onSuccess: (data) => {
          reset(defaults(data));
          setSaved(true);
        },
        onError: (error) => applyServerErrors(error, setError),
      },
    );
  });

  return (
    <section id="profile" aria-labelledby="profile-title" className={sectionClasses}>
      <div className="flex flex-wrap items-center gap-4">
        <Avatar initials={me.initials} src={me.avatarUrl} size="xl" />
        <div className="flex grow flex-col">
          <h2 id="profile-title" className="text-h3">
            {me.name}
          </h2>
          <span className="text-body-sm text-text-muted">{roleLine(t, me)}</span>
        </div>
        <PhotoControls hasPhoto={Boolean(me.avatarUrl)} />
      </div>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Full name")} required error={errors.name?.message}>
            <Input autoComplete="name" {...register("name")} />
          </Field>
          {isOwner && (
            <Field label={t("Job title")} error={errors.title?.message}>
              <Input {...register("title")} />
            </Field>
          )}
          {isStudent && (
            <>
              <Field label={t("Study program")} error={errors.program?.message}>
                <Input list="profile-programs" {...register("program")} />
              </Field>
              <datalist id="profile-programs">
                {programs.data?.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
              <Field label={t("Semester")} error={errors.semester?.message}>
                <select className={cn(controlClasses, "h-12 md:h-10")} {...register("semester")}>
                  <option value="">{t("Choose a semester")}</option>
                  {semesters.map((s) => (
                    <option key={s} value={s}>
                      {t("Semester {semester}", { semester: s })}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          )}
          <Field label={t("Faculty")} hint="Set by your campus">
            <Input disabled readOnly value={me.faculty ?? t("Not set")} />
          </Field>
        </div>
        <Field label={t("Short bio")} error={errors.bio?.message} counter={`${bio.length} / 280`}>
          <Textarea rows={3} {...register("bio")} />
        </Field>
        <div aria-live="polite">
          {update.isError && !Object.keys(errors).length && (
            <Alert tone="error">{failure(t, update.error)}</Alert>
          )}
          {saved && !formState.isDirty && <Alert tone="success">{t("Profile saved.")}</Alert>}
        </div>
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="tertiary"
            disabled={!formState.isDirty || update.isPending}
            onClick={() => reset(defaults(me))}
          >
            {t("Cancel")}
          </Button>
          <Button type="submit" loading={update.isPending}>
            {t("Save profile")}
          </Button>
        </div>
      </form>
    </section>
  );
}

function PhotoControls({ hasPhoto }: { hasPhoto: boolean }) {
  const t = useT();
  const setAvatar = useSetAvatar();
  const removeAvatar = useRemoveAvatar();
  const inputId = useId();
  const error = setAvatar.error ?? removeAvatar.error;
  const busy = setAvatar.isPending || removeAvatar.isPending;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="secondary" size="sm">
          <label
            htmlFor={inputId}
            className="cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-paper-blue"
          >
            <Camera aria-hidden size={16} strokeWidth={1.75} />
            {setAvatar.isPending
              ? t("Uploading…")
              : hasPhoto
                ? t("Change photo")
                : t("Upload photo")}
            <input
              id={inputId}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) {
                  removeAvatar.reset();
                  setAvatar.mutate(file);
                }
              }}
            />
          </label>
        </Button>
        {hasPhoto && (
          <Button
            variant="tertiary"
            size="sm"
            disabled={busy}
            onClick={() => {
              setAvatar.reset();
              removeAvatar.mutate();
            }}
          >
            {t("Remove photo")}
          </Button>
        )}
      </div>
      <p className="text-caption text-text-muted">{t("PNG, JPG or WebP, up to 2 MB.")}</p>
      <div aria-live="polite">{error && <FieldError>{failure(t, error)}</FieldError>}</div>
    </div>
  );
}

function SkillsCard({ me }: { me: Me }) {
  const t = useT();
  const suggestions = useReference("/reference/skills");
  const update = useUpdateProfile();
  const [skills, setSkills] = useState(me.skills);
  const [error, setError] = useState<string | null>(null);

  const change = (next: string[]) => {
    const parsed = skillList.safeParse(next);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your skills.");
      return;
    }
    const previous = skills;
    setSkills(next);
    setError(null);
    update.mutate(
      { skills: next },
      {
        onError: (e) => {
          setSkills(previous);
          setError(e instanceof ApiError && e.fields.skills ? e.fields.skills : failure(t, e));
        },
      },
    );
  };

  return (
    <Section id="skills" title={t("Skills")}>
      <Field
        label={t("Your skills")}
        hint={`${t("Separate skills with a comma or press Enter.")} ${t("Skill match on Explore uses these. {count} of 12.", { count: skills.length })}`}
        error={error ?? undefined}
      >
        <SkillsInput value={skills} onChange={change} suggestions={suggestions.data} />
      </Field>
      <p aria-live="polite" className="text-body-sm text-text-muted">
        {update.isPending ? t("Saving...") : update.isSuccess ? t("Skills saved.") : ""}
      </p>
    </Section>
  );
}

function PrivacyCard({ me }: { me: Me }) {
  const t = useT();
  const update = useUpdatePrivacy();
  const rows = [
    {
      key: "portfolio",
      label: "Public portfolio",
      text: "Anyone with your link can see verified entries you choose.",
      checked: me.privacy.portfolioMode === "share",
      body: (on: boolean) => ({ portfolioMode: on ? ("share" as const) : ("never" as const) }),
    },
    {
      key: "discoverable",
      label: "Let owners find me",
      text: "Owners can suggest a need to you based on your skills.",
      checked: me.privacy.discoverable,
      body: (on: boolean) => ({ discoverable: on }),
    },
    {
      key: "email",
      label: "Email notifications",
      text: "Status changes, returned entries and weekly reminders.",
      checked: me.privacy.emailNotifications,
      body: (on: boolean) => ({ emailNotifications: on }),
    },
  ];

  return (
    <Section id="privacy" title={t("Privacy")}>
      <ul className="flex flex-col divide-y divide-border">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center justify-between gap-4 py-3">
            <span className="flex flex-col">
              <span id={`privacy-${row.key}`} className="text-body-sm font-semibold">
                {t(row.label)}
              </span>
              <span id={`privacy-${row.key}-text`} className="text-body-sm text-text-muted">
                {t(row.text)}
              </span>
            </span>
            <span className="flex min-h-11 items-center">
              <Switch
                checked={row.checked}
                disabled={update.isPending}
                aria-labelledby={`privacy-${row.key}`}
                aria-describedby={`privacy-${row.key}-text`}
                onCheckedChange={(on) => update.mutate(row.body(on))}
              />
            </span>
          </li>
        ))}
      </ul>
      <div aria-live="polite">
        {update.isError && <Alert tone="error">{failure(t, update.error)}</Alert>}
      </div>
    </Section>
  );
}

function AccountCard({ me }: { me: Me }) {
  const t = useT();
  const router = useRouter();
  const logoutAll = useLogoutAll();
  const connected = me.googleConnectedAt ?? me.onboardedAt;
  const detail = [
    connected ? t("Connected {date}", { date: formatDate(connected) }) : null,
    me.campus ? t("Managed by {campus}", { campus: me.campus }) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Section id="account" title={t("Connected Google account")}>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border p-4">
        <div className="flex min-w-0 items-center gap-3">
          <Mail aria-hidden size={20} strokeWidth={1.75} className="shrink-0 text-paper-blue" />
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-mono text-mono text-ink-navy">{me.email}</span>
            {detail && <span className="text-caption text-text-muted">{detail}</span>}
          </div>
        </div>
        <Badge status="verified" icon={ShieldCheck}>
          {t("Campus domain")}
        </Badge>
      </div>
      <p className="text-body-sm text-text-muted">
        {t("We never store your password. Sign in is handled by your campus Google account.")}
      </p>
      {logoutAll.isError && <Alert tone="error">{failure(t, logoutAll.error)}</Alert>}
      <Button
        variant="secondary"
        className="self-start"
        loading={logoutAll.isPending}
        onClick={() => logoutAll.mutate(undefined, { onSuccess: () => router.replace("/signin") })}
      >
        <LogOut aria-hidden size={20} strokeWidth={1.75} />
        {t("Sign out on all devices")}
      </Button>
    </Section>
  );
}

function DeleteCard() {
  const t = useT();
  const request = useRequestDeletion();
  const [confirming, setConfirming] = useState(false);
  const text = t(
    "We delete your profile and logbook within 30 days. Your portfolio link stops working. Owners keep their own project records. The admin reviews each request.",
  );

  return (
    <section
      aria-labelledby="delete-title"
      className="flex flex-col gap-3 rounded-card border border-returned-bg bg-surface p-6"
    >
      <h2 id="delete-title" className="text-h3">
        {t("Delete account")}
      </h2>
      <p className="text-body-sm text-text-muted">{text}</p>
      <div aria-live="polite">
        {request.isSuccess && (
          <Alert tone="success" title={t("Request sent")}>
            {t("The admin reviews your request. You can keep using PaperHouse until then.")}
          </Alert>
        )}
      </div>
      {!request.isSuccess && (
        <Button variant="destructive" className="self-start" onClick={() => setConfirming(true)}>
          <Trash2 aria-hidden size={20} strokeWidth={1.75} />
          {t("Request account deletion")}
        </Button>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        icon={Trash2}
        title={t("Request account deletion?")}
        description={text}
        confirmLabel={t("Request deletion")}
        pending={request.isPending}
        error={request.isError && <FieldError>{failure(t, request.error)}</FieldError>}
        onConfirm={() => request.mutate(undefined, { onSuccess: () => setConfirming(false) })}
      />
    </section>
  );
}
