"use client";

import { ArrowLeft, Check, HandCoins, SearchX } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field, FieldError, RequiredMark } from "@/components/ui/field";
import { controlClasses, Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useT, type T } from "@/i18n/i18n";
import { ApiError, errorCode } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { formatRupiah } from "@/lib/format";
import { ShareButton } from "@/features/projects/share-button";
import { GoalProgress, SimulationLabel } from "./goal-progress";
import {
  acceptsPledges,
  fieldErrors,
  pledgePresets,
  pledgeSchema,
  rupiahDigits,
  supporterTypes,
  type FundingGoal,
  type SupporterType,
} from "./model";
import { usePledge, usePublicGoal, usePublicProjectHeading } from "./queries";

function jakartaToday() {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function failure(t: T, error: unknown) {
  if (error instanceof ApiError && error.status === 429)
    return t("Too many pledges from this network. Try again in a few minutes.");
  return error instanceof ApiError ? t(error.message) : t("Something went wrong. Try again.");
}

export function PledgeSheet() {
  const t = useT();
  const { slug, goalId } = useParams<{ slug: string; goalId: string }>();
  const goal = usePublicGoal(goalId);
  const back = `/projects/${slug}`;

  let body;
  if (goal.isPending)
    body = (
      <div
        role="status"
        aria-busy="true"
        aria-label={t("Loading the funding goal")}
        className="flex flex-col gap-4"
      >
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-28 w-full rounded-card" />
        <Skeleton className="h-64 w-full rounded-card" />
      </div>
    );
  else if (goal.isError && goal.error instanceof ApiError && goal.error.status === 404)
    body = (
      <EmptyState
        icon={SearchX}
        title={t("This funding goal is not available")}
        description={t("The project may be closed or the link may be wrong.")}
      />
    );
  else if (goal.isError)
    body = (
      <ErrorState
        title={t("We could not load the funding goal")}
        description={t("Check your connection and try again.")}
        code={errorCode("FND", goal.error)}
        action={
          <Button variant="secondary" size="sm" onClick={() => goal.refetch()}>
            {t("Try again")}
          </Button>
        }
      />
    );
  else body = <Sheet goal={goal.data} slug={slug} back={back} />;

  return (
    <main
      id="main"
      className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-6 pb-20 md:pt-10"
    >
      <Button asChild variant="tertiary" className="self-start">
        <Link href={back}>
          <ArrowLeft aria-hidden size={20} strokeWidth={1.75} />
          {t("Back to the project")}
        </Link>
      </Button>
      {body}
    </main>
  );
}

function Sheet({ goal, slug, back }: { goal: FundingGoal; slug: string; back: string }) {
  const t = useT();
  const heading = usePublicProjectHeading(slug);
  const [done, setDone] = useState<number>();

  return (
    <section
      aria-labelledby="pledge-title"
      className="flex flex-col gap-6 rounded-sheet bg-surface p-4 shadow-card md:p-6"
    >
      <h1 id="pledge-title" className="text-h2">
        {t("Pledge to {title}", { title: goal.title })}
      </h1>
      <div className="flex flex-col gap-3 rounded-card border border-dashed border-pending bg-canvas p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SimulationLabel />
          <ShareButton title={goal.title} label={t("Share goal")} variant="tertiary" />
        </div>
        {heading.data && (
          <span className="text-body-sm text-text-muted">
            {heading.data.title} · {heading.data.owner}
          </span>
        )}
        {goal.purpose && <p className="text-body-sm">{goal.purpose}</p>}
        <GoalProgress goal={goal} />
      </div>

      {done !== undefined ? (
        <div className="flex flex-col gap-4">
          <Alert tone="success" title={t("Thank you for your pledge")}>
            {t("Your simulated pledge of {amount} is recorded. No money moved.", {
              amount: formatRupiah(done),
            })}
          </Alert>
          <Button asChild variant="secondary" className="self-start">
            <Link href={back}>{t("Back to the project")}</Link>
          </Button>
        </div>
      ) : acceptsPledges(goal, jakartaToday()) ? (
        <PledgeForm goalId={goal.id} back={back} onDone={setDone} />
      ) : (
        <Alert tone="warning" title={t("This funding goal is closed.")}>
          {t("It no longer takes pledges.")}
        </Alert>
      )}
    </section>
  );
}

function PledgeForm({
  goalId,
  back,
  onDone,
}: {
  goalId: string;
  back: string;
  onDone: (amount: number) => void;
}) {
  const t = useT();
  const ids = useId();
  const pledge = usePledge(goalId);
  const [preset, setPreset] = useState<number | "other">(250_000);
  const [other, setOther] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [supporterType, setSupporterType] = useState<SupporterType>("alumni");
  const [message, setMessage] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [local, setLocal] = useState<Record<string, string>>({});

  const amount = preset === "other" ? rupiahDigits(other) : preset;
  const apiError = pledge.error instanceof ApiError ? pledge.error : undefined;
  const server =
    apiError?.code === "simulation_not_acknowledged"
      ? { acknowledgeSimulation: apiError.message }
      : (apiError?.fields ?? {});
  const errors: Record<string, string> = { ...server, ...local };
  const ackError = `${ids}-ack-error`;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = pledgeSchema.safeParse({
      amount,
      anonymous,
      displayName,
      supporterType,
      message,
      acknowledgeSimulation: acknowledged,
    });
    if (!parsed.success) return setLocal(fieldErrors(parsed.error));
    setLocal({});
    const { displayName: name, message: note, ...rest } = parsed.data;
    pledge.mutate(
      { ...rest, displayName: name || undefined, message: note || undefined },
      { onSuccess: () => onDone(parsed.data.amount) },
    );
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-body-sm font-medium">{t("Amount")}</legend>
        <div className="flex flex-wrap gap-2">
          {[...pledgePresets, "other" as const].map((value) => {
            const on = preset === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={on}
                onClick={() => setPreset(value)}
                className={cn(
                  "inline-flex h-11 items-center gap-1.5 rounded-full border px-4 text-body-sm font-medium transition-colors ease-standard",
                  on
                    ? "border-paper-blue bg-blue-50 text-paper-blue"
                    : "border-border bg-surface text-text hover:border-paper-blue",
                )}
              >
                {on && <Check aria-hidden size={16} strokeWidth={1.75} />}
                {value === "other" ? t("Other amount") : formatRupiah(value)}
              </button>
            );
          })}
        </div>
        {preset !== "other" && errors.amount && <FieldError>{errors.amount}</FieldError>}
      </fieldset>
      {preset === "other" && (
        <Field
          label={t("Other amount in rupiah")}
          hint="Between Rp10.000 and Rp100.000.000."
          error={errors.amount}
        >
          <Input
            value={other}
            onChange={(e) => setOther(e.target.value)}
            inputMode="numeric"
            placeholder="150000"
          />
        </Field>
      )}

      <Field
        label={t("Name shown to the project")}
        required={!anonymous}
        error={errors.displayName}
      >
        <Input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          disabled={anonymous}
          maxLength={80}
          autoComplete="name"
        />
      </Field>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <label htmlFor={`${ids}-anon`} className="cursor-pointer text-body-sm">
          {t("Show me as anonymous on the public page")}
        </label>
        <Switch id={`${ids}-anon`} checked={anonymous} onCheckedChange={setAnonymous} />
      </div>

      <Field label={t("You are")} required error={errors.supporterType}>
        <select
          value={supporterType}
          onChange={(e) => setSupporterType(e.target.value as SupporterType)}
          className={cn(controlClasses, "h-12 md:h-10")}
        >
          {supporterTypes.map((s) => (
            <option key={s.value} value={s.value}>
              {t(s.label)}
            </option>
          ))}
        </select>
      </Field>

      <Field
        label={t("Message (optional)")}
        error={errors.message}
        counter={`${message.length} / 200`}
      >
        <Textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={200}
          rows={3}
          placeholder={t("A note for the research team")}
        />
      </Field>

      <div className="flex flex-col gap-1.5">
        <label className="flex min-h-11 cursor-pointer items-start gap-3 text-body-sm">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
            aria-invalid={errors.acknowledgeSimulation ? true : undefined}
            aria-describedby={errors.acknowledgeSimulation ? ackError : undefined}
            aria-required
            className="mt-0.5 size-5 shrink-0 accent-paper-blue"
          />
          <span>
            {t(
              "I understand this is a simulation. No payment is made and no bank details are asked.",
            )}
            <RequiredMark />
          </span>
        </label>
        {errors.acknowledgeSimulation && (
          <FieldError id={ackError}>{errors.acknowledgeSimulation}</FieldError>
        )}
      </div>

      <div aria-live="polite">
        {pledge.isError && !Object.keys(server).length && (
          <Alert tone="error">{failure(t, pledge.error)}</Alert>
        )}
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button asChild variant="tertiary">
          <Link href={back}>{t("Cancel")}</Link>
        </Button>
        <Button type="submit" loading={pledge.isPending}>
          <HandCoins aria-hidden size={20} strokeWidth={1.75} />
          {Number.isFinite(amount)
            ? t("Pledge {amount} (simulation)", { amount: formatRupiah(amount) })
            : t("Pledge (simulation)")}
        </Button>
      </div>
    </form>
  );
}
