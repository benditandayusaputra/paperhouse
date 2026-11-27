"use client";

import { Ban, ChevronLeft, Printer } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { BrandMark } from "@/components/layout/brand";
import { degreeLabels, roleLabel } from "@/components/domain/credit";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { MockDataLabel } from "@/components/domain/prototype";
import { displayUrl, QrImage } from "@/components/domain/qr-block";
import { VerificationSeal } from "@/components/domain/verification-seal";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { usePublicPortfolio } from "@/features/portfolio/queries";
import { PublicLoadError } from "@/features/portfolio/public-states";
import {
  formatDate,
  formatDateRange,
  formatHours,
  formatWeeklyHours,
  shortHash,
} from "@/lib/format";
import { absoluteUrl, studentMeta } from "../portfolio-view";

const printCss =
  "@media print { body > div > header, body > div > footer { display: none !important; } }";

const cell = "border border-border px-3 py-2 text-left";

export function PrintView() {
  const { slug } = useParams<{ slug: string }>();
  const portfolio = usePublicPortfolio(slug);
  if (portfolio.isPending) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-10">
        <PageSkeleton label="Loading portfolio" />
      </main>
    );
  }
  if (portfolio.isError) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-10">
        <PublicLoadError prefix="POR" error={portfolio.error} onRetry={() => portfolio.refetch()} />
      </main>
    );
  }
  if (portfolio.data.status === "revoked") {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-10">
        <EmptyState
          icon={Ban}
          title="This link was revoked by the student"
          description="There is nothing to print while the link is revoked."
        />
      </main>
    );
  }
  const data = portfolio.data;
  const signedAt = data.signature?.signedAt;
  const link = absoluteUrl(`/p/${data.slug}`);
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 print:max-w-none print:p-0">
      <style>{printCss}</style>
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Button asChild variant="tertiary" size="sm">
          <Link href={`/p/${data.slug}`}>
            <ChevronLeft aria-hidden size={16} strokeWidth={1.75} />
            Back to portfolio
          </Link>
        </Button>
        <div className="flex items-center gap-2">
          <MockDataLabel />
          <Button size="sm" onClick={() => window.print()}>
            <Printer aria-hidden size={16} strokeWidth={1.75} />
            Print
          </Button>
        </div>
      </div>

      <article className="flex flex-col gap-7 bg-surface p-8 shadow-card md:p-16 print:p-0 print:shadow-none">
        <div className="flex items-center justify-between gap-4 border-b-2 border-ink-navy pb-4">
          <span className="flex items-center gap-2 text-h3 text-ink-navy">
            <BrandMark className="size-7" />
            PaperHouse
          </span>
          <span className="text-caption text-text-muted">
            Verified research portfolio · printed copy
          </span>
        </div>
        <div className="flex items-start justify-between gap-6">
          <div className="flex flex-col gap-1">
            <h1 className="text-h1">{data.student.name}</h1>
            <p className="text-body-sm text-text-muted">{studentMeta(data.student)}</p>
          </div>
          <VerificationSeal size="sm" variant={data.status === "valid" ? "signed" : "notValid"} />
        </div>
        <table className="w-full border-collapse text-body-sm">
          <thead className="bg-canvas text-caption text-text-muted">
            <tr>
              <th className={cell}>Projects</th>
              <th className={cell}>Verified hours</th>
              <th className={cell}>CRediT roles</th>
              <th className={cell}>Signed</th>
            </tr>
          </thead>
          <tbody className="font-semibold">
            <tr>
              <td className={cell}>{data.totals.projects}</td>
              <td className={cell}>{formatHours(data.totals.minutes)}</td>
              <td className={cell}>{data.totals.roles}</td>
              <td className={cell}>{signedAt ? formatDate(signedAt) : "Not signed"}</td>
            </tr>
          </tbody>
        </table>
        {data.projects.map((project) => {
          const minutes = project.entries.reduce((sum, e) => sum + e.minutes, 0);
          return (
            <section key={project.title} className="flex flex-col gap-4 break-inside-avoid-page">
              <div className="flex flex-col gap-1">
                <h2 className="text-h2">{project.title}</h2>
                <p className="text-body-sm">
                  {formatDateRange(project.startDate, project.endDate)}
                  {project.agreement.version &&
                    ` · Agreement version ${project.agreement.version}${project.agreement.hoursPerWeek ? `, ${formatWeeklyHours(project.agreement.hoursPerWeek)}` : ""}`}{" "}
                  · Verified by {project.owner.name}
                  {project.owner.title && `, ${project.owner.title}`}
                </p>
              </div>
              <table className="w-full border-collapse text-body-sm">
                <thead className="bg-canvas text-caption text-text-muted">
                  <tr>
                    <th className={cell}>CRediT role</th>
                    <th className={cell}>Degree</th>
                  </tr>
                </thead>
                <tbody>
                  {project.agreement.roles?.map((r) => (
                    <tr key={r.role}>
                      <td className={cell}>{roleLabel(r.role)}</td>
                      <td className={cell}>{degreeLabels[r.degree]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <table className="w-full border-collapse text-body-sm">
                <thead className="bg-canvas text-caption text-text-muted">
                  <tr>
                    <th className={cell}>Week</th>
                    <th className={cell}>Verified work</th>
                    <th className={`${cell} text-right`}>Hours</th>
                  </tr>
                </thead>
                <tbody>
                  {project.entries.map((entry) => (
                    <tr key={entry.code}>
                      <td className={`${cell} whitespace-nowrap`}>
                        {formatDateRange(entry.weekStart, entry.weekEnd)}
                      </td>
                      <td className={cell}>{entry.description}</td>
                      <td className={`${cell} text-right tabular-nums`}>
                        {formatHours(entry.minutes)}
                      </td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <td className={cell} />
                    <td className={cell}>Total verified</td>
                    <td className={`${cell} text-right tabular-nums`}>{formatHours(minutes)}</td>
                  </tr>
                </tbody>
              </table>
              {project.agreement.recognition && (
                <p className="text-body-sm">
                  Recognition: {project.agreement.recognition.charAt(0).toLowerCase()}
                  {project.agreement.recognition.slice(1)} Only verified entries are listed.
                </p>
              )}
            </section>
          );
        })}
        <div className="flex items-center gap-6 rounded-card border border-border p-5 break-inside-avoid">
          <QrImage alt="QR code for the verify page" className="size-28" />
          <div className="flex min-w-0 flex-col gap-2">
            <span className="text-h3 text-ink-navy">Scan to verify</span>
            <span className="text-body-sm">
              Scan the code or open the link to check that this record is genuine and unchanged
              since signing.
            </span>
            <span className="font-mono text-mono break-all">{displayUrl(link)}</span>
            {data.signature && signedAt && (
              <span className="font-mono text-mono">
                Signature hash {shortHash(data.signature.contentHash)} · signed{" "}
                {formatDate(signedAt)}
              </span>
            )}
          </div>
        </div>
        <p className="text-caption text-text-muted">
          Printed from PaperHouse, STACK 2026 prototype. Demo uses synthetic data.
        </p>
      </article>
    </main>
  );
}
