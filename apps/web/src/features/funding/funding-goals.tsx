"use client";

import { ExternalLink, FolderOpen, Lock, LockOpen, PiggyBank, Plus, Users } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/domain/confirm-dialog";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { Stat } from "@/components/domain/stat-card";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field, FieldError } from "@/components/ui/field";
import { controlClasses, Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DataTable, TableLoading } from "@/features/admin/table";
import { useConfig } from "@/features/me/queries";
import { useOwnerProject, useOwnerProjects } from "@/features/projects/queries";
import { ShareButton } from "@/features/projects/share-button";
import { todayInJakarta } from "@/features/logbook/schema";
import { useT, type T } from "@/i18n/i18n";
import { ApiError, errorCode } from "@/lib/api/errors";
import type { Schemas } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate, formatRupiah } from "@/lib/format";
import { ProgressBar, SimulationLabel } from "./goal-progress";
import { fieldErrors, goalSchema, rupiahDigits, supporterLabel, type FundingGoal } from "./model";
import { useCreateGoal, useFundingGoals, usePledges, useUpdateGoal } from "./queries";

type Need = Schemas["Need"];

function failure(t: T, error: unknown) {
  return error instanceof ApiError ? t(error.message) : t("Something went wrong. Try again.");
}

function retry(t: T, title: string, error: unknown, refetch: () => void) {
  return (
    <ErrorState
      title={t(title)}
      description={t("Check your connection and try again.")}
      code={errorCode("FND", error)}
      action={
        <Button variant="secondary" size="sm" onClick={refetch}>
          {t("Try again")}
        </Button>
      }
    />
  );
}

export function FundingGoals() {
  const t = useT();
  const config = useConfig();

  let body: ReactNode;
  if (config.isPending) body = <PageSkeleton label="Loading funding goals" />;
  else if (config.isError)
    body = retry(t, "We could not load funding goals", config.error, () => config.refetch());
  else if (!config.data.features.funding)
    body = (
      <EmptyState
        icon={PiggyBank}
        title={t("Funding goals are turned off")}
        description={t("This feature is turned off on this deployment. Ask an admin to enable it.")}
      />
    );
  else
    body = (
      <>
        <Alert tone="warning" title={t("Simulation: no real money moves.")}>
          {t("Nobody is charged and no bank details are collected in this demo.")}
        </Alert>
        <ProjectPicker />
      </>
    );

  return (
    <div className="flex max-w-content flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 md:text-h1">{t("Funding goals")}</h1>
        <span className="text-text-muted">
          {t("Show supporters what the project lacks. Pledges are simulated.")}
        </span>
      </div>
      {body}
    </div>
  );
}

function ProjectPicker() {
  const t = useT();
  const projects = useOwnerProjects();
  const [chosen, setChosen] = useState<string>();

  if (projects.isPending) return <TableLoading label={t("Loading projects")} />;
  if (projects.isError)
    return retry(t, "We could not load your projects", projects.error, () => projects.refetch());
  const list = projects.data.data;
  if (list.length === 0)
    return (
      <EmptyState
        icon={FolderOpen}
        title={t("No projects yet")}
        description={t("Create a project with a funds need to set a funding goal.")}
        action={
          <Button asChild>
            <Link href="/owner/projects/new">{t("New project")}</Link>
          </Button>
        }
      />
    );
  const selected = chosen ?? (list.find((p) => p.fundingPercent !== undefined) ?? list[0]).id;

  return (
    <div className="flex flex-col gap-6">
      <Field label={t("Project")} className="max-w-xl">
        <select
          value={selected}
          onChange={(e) => setChosen(e.target.value)}
          className={cn(controlClasses, "h-12 md:h-10")}
        >
          {list.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </Field>
      <ProjectFunding key={selected} projectId={selected} />
    </div>
  );
}

function ProjectFunding({ projectId }: { projectId: string }) {
  const t = useT();
  const project = useOwnerProject(projectId);
  const goals = useFundingGoals(projectId);

  if (project.isPending || goals.isPending)
    return <TableLoading label={t("Loading funding goals")} />;
  if (project.isError)
    return retry(t, "We could not load the project", project.error, () => project.refetch());
  if (goals.isError)
    return retry(t, "We could not load funding goals", goals.error, () => goals.refetch());

  const fundsNeeds = project.data.needs.filter((n) => n.type === "funds");
  const withoutGoal = fundsNeeds.filter((n) => !goals.data.some((g) => g.needId === n.id));

  if (goals.data.length === 0 && fundsNeeds.length === 0)
    return (
      <EmptyState
        icon={PiggyBank}
        title={t("This project has no funds need")}
        description={t("Add a funds need to the project, then create a funding goal for it.")}
        action={
          <Button asChild variant="secondary">
            <Link href={`/owner/projects/${projectId}/edit?step=2`}>{t("Add a funds need")}</Link>
          </Button>
        }
      />
    );

  return (
    <div className="flex flex-col gap-6">
      {goals.data.map((goal) => (
        <GoalCard key={goal.id} goal={goal} projectId={projectId} slug={project.data.slug} />
      ))}
      {withoutGoal.map((need) => (
        <NewGoal key={need.id} need={need} projectId={projectId} />
      ))}
    </div>
  );
}

function NewGoal({ need, projectId }: { need: Need; projectId: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <Card variant="flat" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-h3">{need.title}</h2>
          <span className="text-body-sm text-text-muted">
            {t("This funds need has no funding goal yet.")}
          </span>
        </div>
        {!open && (
          <Button onClick={() => setOpen(true)}>
            <Plus aria-hidden size={20} strokeWidth={1.75} />
            {t("New goal")}
          </Button>
        )}
      </div>
      {open && (
        <GoalForm
          projectId={projectId}
          needId={need.id}
          initial={{
            title: need.title,
            purpose: need.description ?? "",
            target: need.fundsTarget ? String(need.fundsTarget) : "",
            openUntil: "",
          }}
          onDone={() => setOpen(false)}
        />
      )}
    </Card>
  );
}

type GoalValues = { title: string; purpose: string; target: string; openUntil: string };

function GoalForm({
  projectId,
  needId,
  goal,
  initial,
  onDone,
  reopen = false,
}: {
  projectId: string;
  needId: string;
  goal?: FundingGoal;
  initial: GoalValues;
  onDone: () => void;
  reopen?: boolean;
}) {
  const t = useT();
  const create = useCreateGoal(projectId);
  const update = useUpdateGoal(projectId);
  const save = goal ? update : create;
  const [values, setValues] = useState(initial);
  const [local, setLocal] = useState<Record<string, string>>({});
  const server = save.error instanceof ApiError ? save.error.fields : {};
  const errors = { ...server, ...local };
  const set = (key: keyof GoalValues) => (value: string) =>
    setValues((v) => ({ ...v, [key]: value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = goalSchema.safeParse({
      title: values.title,
      purpose: values.purpose,
      targetAmount: rupiahDigits(values.target),
      openUntil: values.openUntil,
    });
    if (!parsed.success) return setLocal(fieldErrors(parsed.error));
    setLocal({});
    const body = { needId, ...parsed.data, ...(reopen ? { status: "open" as const } : {}) };
    if (goal) update.mutate({ goalId: goal.id, body }, { onSuccess: onDone });
    else create.mutate(body, { onSuccess: onDone });
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <Field label={t("Goal title")} required error={errors.title}>
        <Input
          value={values.title}
          onChange={(e) => set("title")(e.target.value)}
          maxLength={120}
        />
      </Field>
      <Field label={t("Purpose")} error={errors.purpose} counter={`${values.purpose.length} / 300`}>
        <Textarea
          value={values.purpose}
          onChange={(e) => set("purpose")(e.target.value)}
          maxLength={300}
          rows={3}
        />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field
          label={t("Target in rupiah")}
          required
          hint="Between Rp10.000 and Rp1.000.000.000."
          error={errors.targetAmount}
        >
          <Input
            value={values.target}
            onChange={(e) => set("target")(e.target.value)}
            inputMode="numeric"
            placeholder="4500000"
          />
        </Field>
        <Field label={t("Open until")} required error={errors.openUntil}>
          <Input
            type="date"
            value={values.openUntil}
            onChange={(e) => set("openUntil")(e.target.value)}
          />
        </Field>
      </div>
      {errors.needId && <FieldError>{errors.needId}</FieldError>}
      <div aria-live="polite">
        {save.isError && !Object.keys(server).length && (
          <Alert tone="error">{failure(t, save.error)}</Alert>
        )}
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="tertiary" onClick={onDone}>
          {t("Cancel")}
        </Button>
        <Button type="submit" loading={save.isPending}>
          {goal ? t("Save goal") : t("Create goal")}
        </Button>
      </div>
    </form>
  );
}

function GoalCard({
  goal,
  projectId,
  slug,
}: {
  goal: FundingGoal;
  projectId: string;
  slug: string;
}) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [closing, setClosing] = useState(false);
  const [reopening, setReopening] = useState(false);
  const close = useUpdateGoal(projectId);
  const reopen = useUpdateGoal(projectId);
  const closed = goal.status === "closed";
  const expired = goal.openUntil < todayInJakarta();

  const reopenGoal = () => {
    if (expired) {
      setReopening(true);
      setEditing(true);
      return;
    }
    reopen.mutate({
      goalId: goal.id,
      body: {
        needId: goal.needId,
        title: goal.title,
        purpose: goal.purpose,
        targetAmount: goal.targetAmount,
        openUntil: goal.openUntil,
        status: "open",
      },
    });
  };

  const confirmClose = () =>
    close.mutate(
      {
        goalId: goal.id,
        body: {
          needId: goal.needId,
          title: goal.title,
          purpose: goal.purpose,
          targetAmount: goal.targetAmount,
          openUntil: goal.openUntil,
          status: "closed",
        },
      },
      { onSuccess: () => setClosing(false) },
    );

  return (
    <section
      aria-labelledby={`goal-${goal.id}`}
      className="flex flex-col gap-5 rounded-card bg-surface p-4 shadow-card md:p-6"
    >
      <div className="flex flex-wrap items-center gap-3">
        <SimulationLabel />
        {closed ? (
          <Badge status="ended">{t("Closed")}</Badge>
        ) : (
          <span className="text-body-sm text-text-muted">
            {t("Open until {date}", { date: formatDate(goal.openUntil) })}
          </span>
        )}
      </div>

      {editing ? (
        <>
          {reopening && (
            <Alert tone="info">
              {t("This goal ended on {date}. Choose a new open until date to reopen it.", {
                date: formatDate(goal.openUntil),
              })}
            </Alert>
          )}
          <GoalForm
            projectId={projectId}
            needId={goal.needId}
            goal={goal}
            initial={{
              title: goal.title,
              purpose: goal.purpose,
              target: String(goal.targetAmount),
              openUntil: expired && reopening ? "" : goal.openUntil,
            }}
            reopen={reopening}
            onDone={() => {
              setEditing(false);
              setReopening(false);
            }}
          />
        </>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <h2 id={`goal-${goal.id}`} className="text-h3">
              {goal.title}
            </h2>
            {goal.purpose && <p className="text-body-sm text-text-muted">{goal.purpose}</p>}
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Stat label={t("Pledged")} value={formatRupiah(goal.pledged)} />
            <Stat label={t("Target")} value={formatRupiah(goal.targetAmount)} />
            <Stat label={t("Supporters")} value={goal.supporters} />
          </div>
          <div className="flex flex-col gap-2">
            <ProgressBar goal={goal} />
            <div className="flex flex-wrap items-center justify-between gap-2 text-body-sm">
              <span className="font-semibold text-ink-navy">{goal.percent}%</span>
              <span className="text-text-muted">
                {goal.remaining > 0
                  ? t("{amount} to go", { amount: formatRupiah(goal.remaining) })
                  : t("Target reached")}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setEditing(true)}>
              {t("Edit goal")}
            </Button>
            <ShareButton
              url={`/projects/${slug}/pledge/${goal.id}`}
              title={goal.title}
              label={t("Share goal")}
              variant="tertiary"
            />
            <Button asChild variant="tertiary">
              <Link href={`/projects/${slug}/pledge/${goal.id}`}>
                <ExternalLink aria-hidden size={20} strokeWidth={1.75} />
                {t("Preview pledge sheet")}
              </Link>
            </Button>
            {closed ? (
              <Button variant="tertiary" loading={reopen.isPending} onClick={reopenGoal}>
                <LockOpen aria-hidden size={20} strokeWidth={1.75} />
                {t("Reopen goal")}
              </Button>
            ) : (
              <Button variant="tertiary" onClick={() => setClosing(true)}>
                <Lock aria-hidden size={20} strokeWidth={1.75} />
                {t("Close goal")}
              </Button>
            )}
            {reopen.isError && <FieldError>{failure(t, reopen.error)}</FieldError>}
          </div>
        </>
      )}

      <Supporters goalId={goal.id} />

      <ConfirmDialog
        open={closing}
        onOpenChange={setClosing}
        icon={Lock}
        title={t("Close this goal?")}
        description={t("Supporters can no longer pledge. The pledges so far stay on the goal.")}
        confirmLabel={t("Close goal")}
        pending={close.isPending}
        onConfirm={confirmClose}
        error={close.isError && <FieldError>{failure(t, close.error)}</FieldError>}
      />
    </section>
  );
}

function Supporters({ goalId }: { goalId: string }) {
  const t = useT();
  const pledges = usePledges(goalId);

  let body: ReactNode;
  if (pledges.isPending) body = <TableLoading label={t("Loading supporters")} />;
  else if (pledges.isError)
    body = retry(t, "We could not load the supporters", pledges.error, () => pledges.refetch());
  else if (pledges.data.length === 0)
    body = (
      <EmptyState
        icon={Users}
        title={t("No supporters yet")}
        description={t("Share the pledge sheet so supporters can pledge without an account.")}
      />
    );
  else
    body = (
      <DataTable
        className="min-w-[720px]"
        caption={t("Supporters")}
        columns={[
          t("Supporter"),
          t("Type"),
          t("Message"),
          { label: t("Pledge"), align: "right" },
          t("Date"),
        ]}
        rows={pledges.data.map((p) => {
          const anonymous = p.displayName === "Anonymous";
          return {
            key: p.id,
            cells: [
              <span key="n" className="flex items-center gap-2 font-medium text-ink-navy">
                <Avatar initials={anonymous ? "?" : (p.initials ?? "?")} />
                {anonymous ? t("Anonymous") : p.displayName}
              </span>,
              t(supporterLabel(p.supporterType)),
              p.message || <span className="text-text-muted">{t("No message")}</span>,
              <span key="a" className="font-semibold tabular-nums">
                {formatRupiah(p.amount)}
              </span>,
              formatDate(p.createdAt),
            ],
          };
        })}
      />
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-h3">{t("Supporters")}</h3>
        <Chip variant="simulation">{t("Simulation")}</Chip>
      </div>
      {body}
    </div>
  );
}
