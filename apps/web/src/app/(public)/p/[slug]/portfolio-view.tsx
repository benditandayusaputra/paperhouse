"use client";

import { BadgeCheck, Check, Copy, Info, Printer, ScanQrCode, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CreditRoleChip } from "@/components/domain/credit-role-chip";
import { roleLabel } from "@/components/domain/credit";
import { MockDataLabel } from "@/components/domain/prototype";
import { displayUrl, QrImage } from "@/components/domain/qr-block";
import { recordSurface } from "@/components/domain/record-card";
import { Stat } from "@/components/domain/stat-card";
import { SealBlock, VerificationSeal } from "@/components/domain/verification-seal";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { publicLink, publicQrSrc } from "@/features/portfolio/links";
import type { PublicPortfolio } from "@/features/portfolio/queries";
import { useT } from "@/i18n/i18n";
import { cn } from "@/lib/cn";
import { formatDate, formatDateRange, formatHours, formatWeeklyHours } from "@/lib/format";

export function studentMeta(student: PublicPortfolio["student"]) {
  const place = [student.faculty, student.campus].filter(Boolean).join(", ");
  return [student.program, student.semester && `Semester ${student.semester}`, place]
    .filter(Boolean)
    .join(" · ");
}

export function PortfolioView({ data }: { data: PublicPortfolio }) {
  if (data.status === "revoked") return <Revoked slug={data.slug} />;
  return <Portfolio data={data} />;
}

function Revoked({ slug }: { slug: string }) {
  const t = useT();
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col items-center gap-4 px-4 py-16 text-center">
      <MockDataLabel />
      <VerificationSeal variant="revoked" size="lg" />
      <h1 className="text-h1">{t("This link was revoked by the student")}</h1>
      <p className="max-w-md text-text-muted">
        {t(
          "The student turned off this public link. It does not say anything about the work itself.",
        )}
      </p>
      <Button asChild variant="secondary">
        <Link href={`/verify/${slug}`}>{t("Open the verify page")}</Link>
      </Button>
    </main>
  );
}

function Portfolio({ data }: { data: PublicPortfolio }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const valid = data.status === "valid";
  const signedAt = data.signature?.signedAt;
  const link = publicLink(data.verifyUrl, data.slug);
  const copy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <>
      <div className="dotgrid border-b border-border">
        <div className="mx-auto flex max-w-content flex-col gap-6 px-4 pt-12 pb-10 md:px-6">
          <div className="flex flex-wrap items-start justify-between gap-6">
            {valid && signedAt ? (
              <SealBlock signedAt={signedAt} hash={data.signature?.contentHash} />
            ) : (
              <div className="flex items-center gap-4">
                <VerificationSeal variant="notValid" />
                <div className="flex flex-col gap-1">
                  <span className="text-body-sm font-semibold text-returned">{t("Not valid")}</span>
                  <span className="text-body-sm text-text-muted">
                    {t("This record changed after it was signed.")}
                  </span>
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <MockDataLabel />
              <Button asChild variant="secondary" size="sm">
                <Link href={`/p/${data.slug}/print`}>
                  <Printer aria-hidden size={16} strokeWidth={1.75} />
                  {t("Print version")}
                </Link>
              </Button>
              <Button variant="secondary" size="sm" onClick={copy}>
                {copied ? (
                  <Check aria-hidden size={16} strokeWidth={1.75} />
                ) : (
                  <Copy aria-hidden size={16} strokeWidth={1.75} />
                )}
                {copied ? t("Copied") : t("Copy link")}
              </Button>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <h1 className="text-h1 md:text-display">{data.student.name}</h1>
            <p className="text-text-muted">{studentMeta(data.student)}</p>
          </div>
          <div className="grid max-w-3xl grid-cols-2 gap-4 md:grid-cols-4">
            <Stat
              reverse
              size="lg"
              label={data.totals.projects === 1 ? t("Project") : t("Projects")}
              value={data.totals.projects}
            />
            <Stat
              reverse
              size="lg"
              label={t("Verified hours")}
              value={formatHours(data.totals.minutes)}
            />
            <Stat reverse size="lg" label={t("CRediT roles")} value={data.totals.roles} />
            <Stat reverse size="lg" label={t("Verified entries")} value={data.totals.entries} />
          </div>
        </div>
      </div>

      <main className="mx-auto grid w-full max-w-content grid-cols-1 items-start gap-6 px-4 pt-10 pb-20 md:px-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="records" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="records" className="text-h2">
              {t("Verified records")}
            </h2>
            <span className="flex items-center gap-2 text-body-sm text-text-muted">
              <Info aria-hidden size={16} strokeWidth={1.75} />
              {t("Only verified entries appear here.")}
            </span>
          </div>
          {data.projects.map((project) => {
            const minutes = project.entries.reduce((sum, e) => sum + e.minutes, 0);
            return (
              <article
                key={project.title}
                className={cn(recordSurface, "flex flex-col gap-4 p-6 md:p-7")}
              >
                <div className="flex flex-col gap-1 pr-4">
                  <span className="text-caption text-text-muted">
                    {t("Research project · {period}", {
                      period: formatDateRange(project.startDate, project.endDate),
                    })}
                  </span>
                  <h3 className="text-h2">{project.title}</h3>
                  <span className="text-body-sm text-text-muted">
                    {t("Owner and verifier: {name}", {
                      name: [project.owner.name, project.owner.title].filter(Boolean).join(", "),
                    })}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {project.agreement.roles?.map((r) => (
                    <CreditRoleChip key={r.role} role={r.role} degree={r.degree} showDegree />
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3 rounded-control bg-canvas p-4 md:grid-cols-3">
                  <Stat label={t("Verified hours")} value={formatHours(minutes)} />
                  {project.agreement.hoursPerWeek && (
                    <Stat
                      label={t("Agreed")}
                      value={formatWeeklyHours(project.agreement.hoursPerWeek)}
                    />
                  )}
                  {project.agreement.version && (
                    <Stat
                      label={t("Agreement")}
                      value={t("Version {version}", { version: project.agreement.version })}
                    />
                  )}
                </div>
                {project.agreement.recognition && (
                  <p className="text-body-sm text-text-muted">
                    {t("Recognition: {text}", {
                      text:
                        project.agreement.recognition.charAt(0).toLowerCase() +
                        project.agreement.recognition.slice(1),
                    })}
                  </p>
                )}
                <ul className="flex flex-col border-t border-border">
                  {project.entries.map((entry) => (
                    <li
                      key={entry.code}
                      className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border py-3 last:border-b-0"
                    >
                      <span className="w-32 shrink-0 text-caption text-text-muted">
                        {t("Week {week} · {period}", {
                          week: entry.weekNo,
                          period: formatDateRange(entry.weekStart, entry.weekEnd),
                        })}
                      </span>
                      <span className="min-w-0 grow basis-48 text-body-sm">
                        {entry.description}
                      </span>
                      <span className="hidden text-body-sm text-text-muted md:inline">
                        {t(roleLabel(entry.role))}
                      </span>
                      <span className="text-body-sm font-semibold tabular-nums">
                        {formatHours(entry.minutes)}
                      </span>
                      <BadgeCheck
                        aria-label={t("Verified")}
                        size={20}
                        strokeWidth={1.75}
                        className="text-verified"
                      />
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </section>

        <aside className="flex flex-col gap-4">
          <Card className="flex flex-col items-center gap-4 text-center">
            <span className="flex items-center gap-2 text-h3 text-ink-navy">
              <ScanQrCode aria-hidden size={20} strokeWidth={1.75} className="text-paper-blue" />
              {t("Scan to verify")}
            </span>
            <QrImage
              src={publicQrSrc(data.slug)}
              alt={t("QR code that opens the verify page for this portfolio")}
              className="size-48"
            />
            <span className="font-mono text-mono break-all text-ink-navy">{displayUrl(link)}</span>
            {signedAt && (
              <p className="text-body-sm text-text-muted">
                {t(
                  "The verify page checks the server signature and tells you if anything changed since {date}.",
                  { date: formatDate(signedAt) },
                )}
              </p>
            )}
            <Button asChild className="w-full">
              <Link href={`/verify/${data.slug}`}>
                <ShieldCheck aria-hidden size={20} strokeWidth={1.75} />
                {t("Verify this record")}
              </Link>
            </Button>
          </Card>
          <Card variant="flat" className="flex flex-col gap-2">
            <span className="text-body-sm font-semibold text-ink-navy">
              {t("What this record proves")}
            </span>
            <ul className="flex list-disc flex-col gap-2 pl-5 text-body-sm text-text-muted">
              <li>{t("The owner verified each week listed")}</li>
              <li>{t("Roles follow the CRediT taxonomy")}</li>
              <li>{t("Pending or returned weeks are not shown")}</li>
            </ul>
          </Card>
        </aside>
      </main>
    </>
  );
}
