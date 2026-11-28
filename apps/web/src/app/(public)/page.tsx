"use client";

import {
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  GraduationCap,
  Handshake,
  Info,
  LayoutDashboard,
  Megaphone,
  NotebookPen,
  QrCode,
  ScanQrCode,
  Search,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { recordSurface } from "@/components/domain/record-card";
import { SealBlock, VerificationSeal } from "@/components/domain/verification-seal";
import { Avatar } from "@/components/ui/avatar";
import { useScrollReveal } from "@/components/layout/scroll-reveal";
import { Button } from "@/components/ui/button";
import { sessionHome, useSession } from "@/features/me/queries";
import { useT } from "@/i18n/i18n";
import { cn } from "@/lib/cn";
import { demoPortfolioSlug } from "@/lib/demo";
import { formatHours, formatWeeklyHours } from "@/lib/format";

const verifyHref = "/verify";

const steps: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Megaphone,
    title: "Post a need",
    text: "Owners list assistants, informants, funds and resources on one project page.",
  },
  {
    icon: Search,
    title: "Apply",
    text: "Students find roles that match their skills and apply with one profile.",
  },
  {
    icon: Handshake,
    title: "Agree on CRediT roles",
    text: "Both sides approve a Research Agreement with roles, hours, period and recognition.",
  },
  {
    icon: NotebookPen,
    title: "Log and verify",
    text: "Students log weekly work. The owner verifies each entry, and the server signs it.",
  },
];

const audiences: {
  icon: LucideIcon;
  title: string;
  points: string[];
  cta: string;
  href: string;
}[] = [
  {
    icon: GraduationCap,
    title: "Students",
    points: [
      "Find roles matched to your skills",
      "Log 6 h a week in two minutes",
      "Share a portfolio anyone can check",
    ],
    cta: "Find a research role",
    href: "/signin",
  },
  {
    icon: BriefcaseBusiness,
    title: "Project owners",
    points: [
      "Post every need on one page",
      "Choose applicants with skill match",
      "Verify logs from one queue",
    ],
    cta: "Post a need",
    href: "/signin",
  },
  {
    icon: ScanQrCode,
    title: "Verifiers",
    points: [
      "Scholarship committees, HR, study programs",
      "No account needed",
      "See if a record is genuine and unchanged",
    ],
    cta: "Check a record",
    href: verifyHref,
  },
];

const weeks = ["Week 4 · Interviews", "Week 5 · Data cleaning", "Week 6 · Route maps"];

function StepCard({
  n,
  title,
  children,
  align,
  className,
}: {
  n: number;
  title: string;
  children: ReactNode;
  align: "start" | "end";
  className?: string;
}) {
  return (
    <div
      data-reveal
      className={cn(
        "relative flex w-full max-w-[360px] flex-col gap-3 rounded-card border border-border bg-surface px-5 py-4 shadow-card",
        align === "end" ? "self-end" : "self-start",
        className,
      )}
    >
      <div className="flex items-center gap-2">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-paper-blue text-caption text-on-accent">
          {n}
        </span>
        <span className="grow text-body-sm font-semibold text-ink-navy">{title}</span>
      </div>
      {children}
    </div>
  );
}

function Overline({ children }: { children: ReactNode }) {
  return <span className="text-overline text-paper-blue uppercase">{children}</span>;
}

export default function Home() {
  const t = useT();
  const session = useSession();
  const root = useRef<HTMLElement>(null);
  useScrollReveal(root);
  return (
    <main ref={root} id="main" className="flex flex-col">
      <section className="dotgrid border-b border-border">
        <div className="mx-auto grid w-full max-w-content items-center gap-16 px-4 py-16 md:px-6 md:py-22 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
          <div data-reveal className="flex flex-col gap-6">
            <Overline>{t("Pilot · Faculty of Computing, Universitas Demo Nusantara")}</Overline>
            <h1 className="text-display text-ink-navy">
              {t("Find research roles. Prove every contribution.")}
            </h1>
            <p className="max-w-[520px] text-body text-text-muted">
              {t(
                "Lecturers post what their research needs. Students apply with one profile, agree on CRediT roles, log their work every week, and share a portfolio the server signs.",
              )}
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Button asChild size="lg">
                {session.data ? (
                  <Link href={sessionHome(session.data)}>
                    <LayoutDashboard aria-hidden size={20} strokeWidth={1.75} />
                    {t("Open my dashboard")}
                  </Link>
                ) : (
                  <Link href="/signin">
                    <GraduationCap aria-hidden size={20} strokeWidth={1.75} />
                    {t("Sign in with campus Google")}
                  </Link>
                )}
              </Button>
              <Button asChild size="lg" variant="secondary">
                <Link href={verifyHref}>
                  <ScanQrCode aria-hidden size={20} strokeWidth={1.75} />
                  {t("See how verification works")}
                </Link>
              </Button>
            </div>
            <span className="flex items-start gap-2 text-body-sm text-text-muted">
              <Info aria-hidden size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />
              {t(
                "Demo uses synthetic data. Sign in with an allowed campus Google account, or use a demo account on the sign-in page.",
              )}
            </span>
          </div>

          <figure
            aria-label={t("How a week of research work becomes a record anyone can check")}
            data-parallax
            className="relative m-0 flex flex-col gap-5 py-2"
          >
            <div
              aria-hidden
              className="absolute top-10 bottom-10 left-1/2 border-l-2 border-dashed border-mist"
            />
            <div
              className={cn(recordSurface, "flex w-full max-w-[360px] flex-col gap-3 px-5 py-4")}
            >
              <div className="flex items-center gap-2">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-paper-blue text-caption text-on-accent">
                  1
                </span>
                <span className="grow text-body-sm font-semibold text-ink-navy">
                  {t("Logged every week")}
                </span>
                <span className="pr-4 text-caption text-text-muted">{formatWeeklyHours(6)}</span>
              </div>
              <ul className="flex flex-col">
                {weeks.map((week) => (
                  <li
                    key={week}
                    className="flex items-center gap-3 border-b border-border py-2 last:border-b-0"
                  >
                    <NotebookPen
                      aria-hidden
                      size={20}
                      strokeWidth={1.75}
                      className="text-text-muted"
                    />
                    <span className="grow text-body-sm">{t(week)}</span>
                    <span className="text-body-sm font-semibold tabular-nums">
                      {formatHours(360)}
                    </span>
                    <BadgeCheck
                      role="img"
                      aria-label={t("Verified")}
                      size={20}
                      strokeWidth={1.75}
                      className="text-verified"
                    />
                  </li>
                ))}
              </ul>
            </div>
            <StepCard n={2} title={t("Verified and signed")} align="end">
              <div className="flex items-center gap-3">
                <Avatar initials="NP" size="lg" />
                <div className="flex grow flex-col">
                  <span className="text-body-sm font-semibold">Nadia Putri</span>
                  <span className="text-caption text-text-muted">
                    {t("36 h verified · 3 CRediT roles")}
                  </span>
                  <span className="font-mono text-mono text-text-muted">a3f9...c21e</span>
                </div>
                <VerificationSeal size="sm" />
              </div>
            </StepCard>
            <StepCard n={3} title={t("Shared with one QR code")} align="start">
              <div className="flex items-center gap-4">
                <span className="flex size-20 shrink-0 items-center justify-center rounded-control border border-border bg-surface">
                  <QrCode aria-hidden size={56} strokeWidth={1.25} className="text-ink-navy" />
                </span>
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="font-mono text-mono break-all text-ink-navy">
                    paperhouse/p/{demoPortfolioSlug}
                  </span>
                  <span className="text-caption text-text-muted">
                    {t("On a CV or a scholarship form")}
                  </span>
                </div>
              </div>
            </StepCard>
            <StepCard
              n={4}
              title={t("Checked by anyone")}
              align="end"
              className="border-verified-bg"
            >
              <div className="flex items-center gap-3">
                <VerificationSeal variant="valid" size="sm" />
                <div className="flex flex-col">
                  <span className="text-body-sm font-semibold text-verified">
                    {t("Valid record")}
                  </span>
                  <span className="text-caption text-text-muted">
                    {t("Signature matches · unchanged since signing")}
                  </span>
                </div>
              </div>
            </StepCard>
          </figure>
        </div>
      </section>

      <section
        id="how"
        className="mx-auto flex w-full max-w-content scroll-mt-20 flex-col gap-8 px-4 py-16 md:px-6 md:py-22"
      >
        <div data-reveal className="flex max-w-[640px] flex-col gap-2">
          <Overline>{t("How it works")}</Overline>
          <h2 className="text-h1 text-ink-navy">{t("Four steps from a post to a proof")}</h2>
          <p className="text-text-muted">
            {t(
              "Each step leaves a record. Only steps the owner verifies reach the public portfolio.",
            )}
          </p>
        </div>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(({ icon: Icon, title, text }, i) => (
            <li
              key={title}
              data-reveal
              className="flex flex-col gap-3 rounded-card border border-border bg-surface p-6"
            >
              <div className="flex items-center justify-between">
                <span className="flex size-12 items-center justify-center rounded-card bg-blue-50 text-paper-blue">
                  <Icon aria-hidden size={24} strokeWidth={1.75} />
                </span>
                <span aria-hidden className="text-h2 text-border">
                  {i + 1}
                </span>
              </div>
              <h3 className="text-h3 text-ink-navy">{t(title)}</h3>
              <p className="text-body-sm text-text-muted">{t(text)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-border bg-canvas">
        <div className="mx-auto flex w-full max-w-content flex-col gap-8 px-4 py-16 md:px-6 md:py-22">
          <div data-reveal className="flex flex-col gap-2">
            <Overline>{t("Who it is for")}</Overline>
            <h2 className="text-h1 text-ink-navy">{t("One record, three audiences")}</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {audiences.map(({ icon: Icon, title, points, cta, href }) => (
              <div
                key={title}
                data-reveal
                className="flex flex-col gap-4 rounded-card bg-surface p-6 shadow-card"
              >
                <Icon aria-hidden size={32} strokeWidth={1.75} className="text-paper-blue" />
                <h3 className="text-h3 text-ink-navy">{t(title)}</h3>
                <ul className="flex list-disc flex-col gap-2 pl-5 text-body-sm text-text-muted">
                  {points.map((p) => (
                    <li key={p}>{t(p)}</li>
                  ))}
                </ul>
                <Link
                  href={href}
                  className="mt-auto flex min-h-11 items-center gap-1.5 self-start text-body-sm font-medium text-paper-blue hover:underline"
                >
                  {t(cta)}
                  <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-content px-4 py-16 md:px-6 md:py-22">
        <div
          data-reveal
          className="dotgrid flex flex-col gap-8 rounded-sheet border border-border p-6 md:flex-row md:items-center md:gap-12 md:px-12 md:py-10"
        >
          <span className="flex size-42 shrink-0 items-center justify-center rounded-card border border-border bg-surface">
            <QrCode aria-hidden size={120} strokeWidth={1.25} className="text-ink-navy" />
          </span>
          <div className="flex grow flex-col gap-3">
            <Overline>{t("Scan to verify")}</Overline>
            <h2 className="text-h2 text-ink-navy">{t("Every portfolio carries a QR code")}</h2>
            <p className="max-w-[560px] text-text-muted">
              {t(
                "Scanning it checks the server signature and shows whether anything changed since signing. No sign in, no app.",
              )}
            </p>
            <Button asChild variant="secondary" className="self-start">
              <Link href={verifyHref}>{t("Open the verify page")}</Link>
            </Button>
          </div>
          <SealBlock signedAt="2026-10-28" hash="a3f900000000c21e" />
        </div>
      </section>
    </main>
  );
}
