"use client";

import { CoverPicker } from "./cover-picker";
import {
  ArrowLeft,
  ArrowRight,
  ClipboardPaste,
  ExternalLink,
  FolderOpen,
  Megaphone,
  Pencil,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import type { ZodType } from "zod";
import { NeedCard, NeedTypeChip, needMeta } from "@/components/domain/need-card";
import { ProjectBody } from "@/components/domain/project-body";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useConfig, useMe } from "@/features/me/queries";
import { Stepper } from "@/features/onboarding/stepper";
import { useT } from "@/i18n/i18n";
import { ApiError, errorCode } from "@/lib/api/errors";
import { applyServerErrors, zodResolver } from "@/lib/forms";
import { toPublicPreview } from "./preview";
import {
  emptyNeed,
  fromNeed,
  needSchemaFor,
  previewNeed,
  projectSchema,
  toNeedInput,
  toProjectInput,
  type NeedFormValues,
  type ProjectValues,
} from "./schema";
import { NeedForm } from "./need-form";
import { PublishBar, usePublishAction, useScrolledPast, type PublishAction } from "./publish-bar";
import { useOwnerProject, useSaveNeed, useSaveProject, type OwnerProject } from "./queries";

const steps = ["Project info", "Needs", "Review and publish"];

function messageOf(error: unknown) {
  return error instanceof ApiError ? error.message : "Something went wrong. Try again.";
}

function parseStep(value: string | null): 1 | 2 | 3 {
  const n = Number(value);
  return n === 2 || n === 3 ? n : 1;
}

function Header({ project, step }: { project?: OwnerProject; step: number }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        {project && <span className="text-body-sm text-text-muted">{project.title}</span>}
        <h1 className="text-h2 md:text-h1">{t("Post what your project needs")}</h1>
      </div>
      <Stepper steps={steps.map((label) => t(label))} current={step} />
    </div>
  );
}

export function ProjectWizard() {
  const params = useParams<{ id?: string }>();
  const id = params.id;
  const search = useSearchParams();
  const step = id ? parseStep(search.get("step")) : 1;
  const project = useOwnerProject(id);
  const t = useT();

  if (id && project.isPending) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={t("Loading project")}
        className="flex flex-col gap-6"
      >
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-96 w-full rounded-card" />
      </div>
    );
  }

  if (id && project.isError) {
    if (project.error instanceof ApiError && project.error.status === 404) {
      return (
        <EmptyState
          icon={FolderOpen}
          title={t("Project not found")}
          description={t("It may have been deleted, or it belongs to another owner.")}
          action={
            <Button asChild variant="secondary">
              <Link href="/owner/projects">{t("Back to my projects")}</Link>
            </Button>
          }
        />
      );
    }
    return (
      <ErrorState
        title={t("We could not load this project")}
        description={t("Check your connection and try again.")}
        code={errorCode("PRJ", project.error)}
        action={
          <Button variant="secondary" size="sm" onClick={() => project.refetch()}>
            {t("Try again")}
          </Button>
        }
      />
    );
  }

  const data = project.data;
  return (
    <div className="flex flex-col gap-6">
      <Header project={data} step={step} />
      {step === 1 && <ProjectInfoStep project={data} />}
      {step === 2 && data && <NeedsStep project={data} />}
      {step === 3 && data && <ReviewStep project={data} />}
    </div>
  );
}

function ProjectInfoStep({ project }: { project?: OwnerProject }) {
  const router = useRouter();
  const t = useT();
  const save = useSaveProject(project?.id);
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, watch, setError, formState } = useForm<ProjectValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      title: project?.title ?? "",
      abstract: project?.abstract ?? "",
      faculty: project?.faculty ?? "",
      program: project?.program ?? "",
      startDate: project?.startDate ?? "",
      endDate: project?.endDate ?? "",
    },
  });
  const errors = formState.errors;
  const abstract = watch("abstract") ?? "";

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    save.mutate(toProjectInput(values), {
      onSuccess: (saved) => router.push(`/owner/projects/${saved.id}/edit?step=2`),
      onError: (error) => {
        if (!applyServerErrors(error, setError)) setFormError(messageOf(error));
      },
    });
  });

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-6">
      <Card className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h2 className="text-h3">{t("Project info")}</h2>
          <span className="text-body-sm text-text-muted">
            {t("Students see this on the public page and on Explore needs.")}
          </span>
        </div>
        {project ? (
          <CoverPicker project={project} />
        ) : (
          <p className="text-body-sm text-text-muted">
            {t("You can add an optional cover photo after you save the project info.")}
          </p>
        )}
        <Field label={t("Project title")} required error={errors.title?.message}>
          <Input {...register("title")} />
        </Field>
        <Field
          label={t("Abstract")}
          error={errors.abstract?.message}
          counter={`${abstract.length} / 1500`}
        >
          <Textarea rows={6} {...register("abstract")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Faculty")} error={errors.faculty?.message}>
            <Input {...register("faculty")} />
          </Field>
          <Field label={t("Study program")} error={errors.program?.message}>
            <Input {...register("program")} />
          </Field>
          <Field label={t("Start date")} error={errors.startDate?.message}>
            <Input type="date" {...register("startDate")} />
          </Field>
          <Field label={t("End date")} error={errors.endDate?.message}>
            <Input type="date" {...register("endDate")} />
          </Field>
        </div>
      </Card>
      {formError && <Alert tone="error">{t(formError)}</Alert>}
      <div className="flex items-center justify-between gap-3">
        <Button asChild variant="tertiary">
          <Link href="/owner/projects">{t("Cancel")}</Link>
        </Button>
        <Button type="submit" loading={save.isPending}>
          {t("Continue")}
          <ArrowRight aria-hidden size={20} strokeWidth={1.75} />
        </Button>
      </div>
    </form>
  );
}

function PublishPanel({ project, action }: { project: OwnerProject; action: PublishAction }) {
  const publish = action.mutation;
  const t = useT();
  const count = project.needs.length;

  if (project.status !== "draft") {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="success" title={t("Your project is published")}>
          {t("Students can find it on Explore needs. Applicants are told about changes you make.")}
        </Alert>
        <Button asChild variant="secondary" className="w-full">
          <Link href={`/owner/projects/${project.id}`}>
            <ExternalLink aria-hidden size={20} strokeWidth={1.75} />
            {t("Open project")}
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {count > 0 ? (
        <div className="flex flex-col gap-2 rounded-card border border-blue-100 bg-blue-50 p-4">
          <span className="text-body-sm font-semibold text-ink-navy">{t("Ready to publish")}</span>
          <span className="text-body-sm text-ink-navy">
            {count === 1
              ? t(
                  "{count} need · public page and Explore. You can edit after publishing; applicants are told about changes.",
                  { count },
                )
              : t(
                  "{count} needs · public page and Explore. You can edit after publishing; applicants are told about changes.",
                  { count },
                )}
          </span>
        </div>
      ) : (
        <Alert tone="warning">{t("Add at least one need before you publish.")}</Alert>
      )}
      {publish.isError && <Alert tone="error">{t(messageOf(publish.error))}</Alert>}
      <Button
        className="w-full"
        disabled={count === 0}
        loading={publish.isPending}
        onClick={action.publish}
      >
        {!publish.isPending && <Megaphone aria-hidden size={20} strokeWidth={1.75} />}
        {t("Publish project")}
      </Button>
      <Button asChild variant="tertiary" className="w-full">
        <Link href="/owner/projects">{t("Save draft")}</Link>
      </Button>
    </div>
  );
}

function NeedsList({ project, onEdit }: { project: OwnerProject; onEdit: (id: string) => void }) {
  const t = useT();
  return (
    <Card variant="flat" className="flex flex-col gap-1">
      <h2 className="mb-2 text-h3">{t("Needs on this project")}</h2>
      {project.needs.length === 0 ? (
        <p className="text-body-sm text-text-muted">
          {t("No needs yet. Add at least one need before you publish.")}
        </p>
      ) : (
        <ul className="flex flex-col">
          {project.needs.map((need) => (
            <li
              key={need.id}
              className="flex items-start gap-3 border-b border-border py-3 last:border-b-0"
            >
              <div className="flex min-w-0 grow flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <NeedTypeChip type={need.type} />
                  {need.type === "funds" && <Chip variant="simulation">{t("Simulation")}</Chip>}
                </div>
                <span className="text-body-sm">
                  {need.title}
                  <span className="text-text-muted"> · {needMeta(need, t)}</span>
                </span>
              </div>
              <Button
                variant="tertiary"
                size="sm"
                className="shrink-0"
                onClick={() => onEdit(need.id)}
                aria-label={t("Edit {title}", { title: need.title })}
              >
                <Pencil aria-hidden size={16} strokeWidth={1.75} />
                {t("Edit")}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function NeedsStep({ project }: { project: OwnerProject }) {
  const me = useMe();
  const pasteToPost = useConfig().data?.features.pasteToPost;
  const t = useT();
  const saveNeed = useSaveNeed(project.id);
  const publishAction = usePublishAction(project);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<NeedFormValues>({
    resolver: zodResolver(needSchemaFor(project) as unknown as ZodType<NeedFormValues>),
    defaultValues: emptyNeed,
  });
  const values = form.watch();

  const startEdit = (needId: string) => {
    const need = project.needs.find((n) => n.id === needId);
    if (!need) return;
    setEditingId(needId);
    setFormError(null);
    form.reset(fromNeed(need));
    window.scrollTo({ top: 0 });
  };

  const cancel = () => {
    setEditingId(undefined);
    setFormError(null);
    form.reset(emptyNeed);
  };

  const onSubmit = form.handleSubmit((v) => {
    setFormError(null);
    saveNeed.mutate(
      { needId: editingId, body: toNeedInput(v) },
      {
        onSuccess: cancel,
        onError: (error) => {
          if (!applyServerErrors(error, form.setError)) setFormError(messageOf(error));
        },
      },
    );
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-6">
        {pasteToPost && (
          <Button asChild variant="secondary" className="self-start">
            <Link href={`/owner/projects/${project.id}/paste`}>
              <ClipboardPaste aria-hidden size={20} strokeWidth={1.75} />
              {t("Paste a message")}
            </Link>
          </Button>
        )}
        <NeedForm
          form={form}
          period={project}
          editing={Boolean(editingId)}
          saving={saveNeed.isPending}
          formError={formError}
          onSubmit={onSubmit}
          onCancel={cancel}
        />
        <NeedsList project={project} onEdit={startEdit} />
        <div className="flex items-center justify-between gap-3">
          <Button asChild variant="tertiary">
            <Link href={`/owner/projects/${project.id}/edit?step=1`}>
              <ArrowLeft aria-hidden size={20} strokeWidth={1.75} />
              {t("Back")}
            </Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href={`/owner/projects/${project.id}/edit?step=3`}>
              {t("Review")}
              <ArrowRight aria-hidden size={20} strokeWidth={1.75} />
            </Link>
          </Button>
        </div>
      </div>
      <aside aria-label={t("Live preview")} className="flex flex-col gap-3">
        <span className="text-overline text-text-muted uppercase">{t("Live preview")}</span>
        <NeedCard
          need={previewNeed(values, t("Role title"))}
          project={project}
          owner={{ name: me.data?.name ?? project.owner.name }}
          headingLevel="h3"
          actions={
            <span aria-hidden className={buttonVariants({ size: "sm" })}>
              {t("Apply")}
            </span>
          }
        />
        <span className="text-body-sm text-text-muted">
          {t("This is how students see it on Explore needs.")}
        </span>
        <PublishPanel project={project} action={publishAction} />
      </aside>
    </div>
  );
}

function ReviewStep({ project }: { project: OwnerProject }) {
  const me = useMe();
  const t = useT();
  const publishAction = usePublishAction(project);
  const panel = useRef<HTMLDivElement>(null);
  const scrolledPast = useScrolledPast(panel);
  return (
    <div className="flex flex-col gap-6">
      {project.status === "draft" && (
        <PublishBar project={project} action={publishAction} visible={scrolledPast} />
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card variant="flat" className="flex flex-col gap-4">
          <h2 className="text-h3">{t("Review and publish")}</h2>
          <p className="text-body-sm text-text-muted">
            {t(
              "This is the public page students and visitors see. Check the abstract and each need before you publish.",
            )}
          </p>
          <div>
            <Button asChild variant="tertiary" size="sm">
              <Link href={`/owner/projects/${project.id}/edit?step=2`}>
                <ArrowLeft aria-hidden size={16} strokeWidth={1.75} />
                {t("Back to needs")}
              </Link>
            </Button>
          </div>
        </Card>
        <div ref={panel}>
          <PublishPanel project={project} action={publishAction} />
        </div>
      </div>
      <div className="rounded-card border border-dashed border-border p-4 md:p-6">
        <ProjectBody project={toPublicPreview(project, me.data?.campus)} needAction={() => null} />
      </div>
    </div>
  );
}
