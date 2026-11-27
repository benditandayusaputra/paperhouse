"use client";

import {
  Clock,
  Compass,
  ExternalLink,
  Lock,
  NotebookPen,
  SearchX,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useT, type T } from "@/i18n/i18n";
import { ApiError, errorCode } from "@/lib/api/errors";
import { CopyButton } from "./copy-button";
import {
  useGiveConsent,
  usePublicSession,
  type ConsentReceipt,
  type PublicSession,
} from "./queries";
import { ReceiptBody } from "./receipt";

export const consentMain = "mx-auto flex w-full max-w-[680px] flex-col gap-6 px-4 pt-8 pb-16";

export function ConsentLoading({ label }: { label: string }) {
  const t = useT();
  return (
    <div role="status" aria-busy="true" aria-label={t(label)} className="flex flex-col gap-4">
      <Skeleton className="h-4 w-64 max-w-full" />
      <Skeleton className="h-10 w-96 max-w-full" />
      <Skeleton className="h-80 w-full rounded-card" />
    </div>
  );
}

export function isNotFound(error: unknown) {
  return error instanceof ApiError && (error.status === 404 || error.status === 422);
}

export function ConsentView({ slug }: { slug: string }) {
  const t = useT();
  const session = usePublicSession(slug);
  const [receipt, setReceipt] = useState<ConsentReceipt | null>(null);

  let body: ReactNode;
  if (session.isPending) body = <ConsentLoading label="Loading the consent page" />;
  else if (session.isError)
    body = isNotFound(session.error) ? (
      <EmptyState
        icon={SearchX}
        title={t("This consent page is not available")}
        description={t("The session may be closed. Ask the researcher for a new link.")}
      />
    ) : (
      <ErrorState
        title={t("We could not load the consent page")}
        description={t("Check your connection and try again.")}
        code={errorCode("CON", session.error)}
        action={
          <Button variant="secondary" size="sm" onClick={() => session.refetch()}>
            {t("Try again")}
          </Button>
        }
      />
    );
  else
    body = (
      <>
        <Header session={session.data} />
        {receipt?.receiptToken ? (
          <>
            <PrivateLink receipt={receipt} />
            <ReceiptBody token={receipt.receiptToken} receipt={receipt} />
          </>
        ) : (
          <ConsentForm
            slug={slug}
            session={session.data}
            onAgreed={setReceipt}
            onStale={() => session.refetch()}
          />
        )}
      </>
    );

  return (
    <main id="main" className={consentMain}>
      {body}
    </main>
  );
}

function Header({ session }: { session: PublicSession }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-2">
      <span className="text-body-sm text-text-muted">
        {[session.project.title, session.owner.name].filter(Boolean).join(" · ")}
      </span>
      <h1 className="text-h2 md:text-h1">{session.topic}</h1>
      <span className="text-text-muted">
        {t("{count} minutes", { count: session.durationMinutes })}
      </span>
    </div>
  );
}

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 border-t border-border pt-4 first:border-t-0 first:pt-0">
      <Icon aria-hidden size={20} strokeWidth={1.75} className="mt-0.5 shrink-0 text-paper-blue" />
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-body font-semibold text-ink-navy">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function failure(t: T, error: unknown) {
  if (!(error instanceof ApiError)) return t("Something went wrong. Try again.");
  if (error.code === "no_slots_left") return t("All seats in this session are taken.");
  return t(error.message);
}

function ConsentForm({
  slug,
  session,
  onAgreed,
  onStale,
}: {
  slug: string;
  session: PublicSession;
  onAgreed: (receipt: ConsentReceipt) => void;
  onStale: () => void;
}) {
  const t = useT();
  const give = useGiveConsent(slug);
  const [checked, setChecked] = useState(false);
  const consent = session.consent;
  const full = session.slotsLeft <= 0;
  const text = "text-body-sm whitespace-pre-line break-words";

  const agree = () =>
    give.mutate(consent.version ?? "", {
      onSuccess: onAgreed,
      onError: (error) => {
        if (error instanceof ApiError && error.status === 409) onStale();
      },
    });

  return (
    <div className="flex flex-col gap-4">
      <Card aria-label={t("Consent information")} role="region" className="flex flex-col gap-4">
        <Section icon={Compass} title={t("Why we are asking")}>
          <p className={text}>{consent.why}</p>
        </Section>
        <Section icon={NotebookPen} title={t("What we record")}>
          <p className={text}>{consent.whatWeRecord}</p>
          <p className="text-body-sm text-text-muted">
            {t("Your name is not in the notes. You get a code such as INF-08.")}
          </p>
        </Section>
        <Section icon={Clock} title={t("How long we keep it")}>
          <p className={text}>{consent.retention}</p>
        </Section>
        <Section icon={ShieldCheck} title={t("Your rights")}>
          <p className={text}>{consent.rights}</p>
        </Section>
      </Card>
      <p className="flex items-center gap-3 rounded-card border border-border bg-canvas p-4 text-body-sm text-text-muted">
        <Lock aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
        {t("Time, place and contact appear after you agree.")}
      </p>
      {full ? (
        <Alert tone="warning" title={t("This session is full")}>
          {t("All seats in this session are taken. Ask the researcher about another session.")}
        </Alert>
      ) : (
        <>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-card border border-border bg-surface p-4 text-body-sm has-focus-visible:outline-2 has-focus-visible:outline-paper-blue">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-paper-blue"
            />
            <span>
              {t("I have read this and I agree to take part. I know I can withdraw at any time.")}
            </span>
          </label>
          <div aria-live="polite">
            {give.isError && <Alert tone="error">{failure(t, give.error)}</Alert>}
          </div>
          <Button size="lg" disabled={!checked} loading={give.isPending} onClick={agree}>
            <ShieldCheck aria-hidden size={20} strokeWidth={1.75} />
            {t("I agree")}
          </Button>
          <span className="text-center text-caption text-text-muted">
            {t("We record the time you agree and the consent version ({version}).", {
              version: consent.version ?? "",
            })}
          </span>
        </>
      )}
    </div>
  );
}

function PrivateLink({ receipt }: { receipt: ConsentReceipt }) {
  const t = useT();
  const url = receipt.receiptUrl ?? "";
  const path = `/consent/receipt/${receipt.receiptToken}`;
  return (
    <Alert tone="warning" title={t("Keep your private link")}>
      <div className="flex flex-col gap-3">
        <p>
          {t(
            "We show this link only once. Save it to see your session again or to withdraw later. Anyone with the link can withdraw your consent.",
          )}
        </p>
        <label className="flex flex-col gap-1.5">
          <span className="font-medium">{t("Your private receipt link")}</span>
          <Input readOnly value={url} className="font-mono" onFocus={(e) => e.target.select()} />
        </label>
        <div className="flex flex-wrap gap-2">
          <CopyButton value={url} label={t("Copy link")} />
          <Button asChild variant="tertiary" size="sm">
            <Link href={path}>
              <ExternalLink aria-hidden size={20} strokeWidth={1.75} />
              {t("Open receipt page")}
            </Link>
          </Button>
        </div>
      </div>
    </Alert>
  );
}
