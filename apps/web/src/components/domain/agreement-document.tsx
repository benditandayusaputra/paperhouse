"use client";

import { History } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import type { Schemas } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate, formatDateRange, formatWeeklyHours } from "@/lib/format";
import { useT, type T } from "@/i18n/i18n";
import { DegreeDot } from "./credit-role-chip";
import { degreeLabels, roleLabel } from "./credit";

type Agreement = Schemas["AgreementSummary"];
type AgreementVersion = Schemas["AgreementVersion"];

export function recognitionLines(recognition: Schemas["Recognition"], t: T) {
  return [
    recognition.acknowledgement && t("Named in the acknowledgements of all outputs."),
    recognition.coauthorCondition &&
      t("Co-author {condition}.", { condition: recognition.coauthorCondition }),
    recognition.certificate && t("Certificate from the faculty."),
  ].filter((line): line is string => Boolean(line));
}

function personLine(person: Schemas["PersonRef"], t: T) {
  if (person.title) return person.title;
  if (person.program)
    return person.semester
      ? t("{program}, semester {semester}", { program: person.program, semester: person.semester })
      : person.program;
  return undefined;
}

function Approvals({ version }: { version: AgreementVersion }) {
  const t = useT();
  const owner =
    version.status === "draft" ? (
      <Badge status="draft">{t("Draft, not sent")}</Badge>
    ) : (
      <Badge status="verified">
        {t("Approved {date}", { date: formatDate(version.ownerApprovedAt ?? version.createdAt) })}
      </Badge>
    );
  const student =
    version.status === "draft" ? (
      <Badge status="draft">{t("Not sent yet")}</Badge>
    ) : version.status === "sent" ? (
      <Badge status="pending">{t("Awaiting approval")}</Badge>
    ) : version.status === "change_requested" ? (
      <Badge status="returned">{t("Change requested")}</Badge>
    ) : (
      <Badge status="verified">
        {t("Approved {date}", {
          date: formatDate(version.studentApprovedAt ?? version.createdAt),
        })}
      </Badge>
    );
  return (
    <footer
      aria-label={t("Approvals")}
      className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2"
    >
      <div className="flex flex-col items-start gap-2">
        <span className="text-caption text-text-muted">{t("Project owner")}</span>
        {owner}
      </div>
      <div className="flex flex-col items-start gap-2">
        <span className="text-caption text-text-muted">{t("Student")}</span>
        {student}
      </div>
    </footer>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h3 id={id} className="text-h3">
        {title}
      </h3>
      {children}
    </section>
  );
}

type AgreementDocumentProps = {
  agreement: Agreement;
  version: AgreementVersion;
  previous?: AgreementVersion;
  className?: string;
};

export function AgreementDocument({
  agreement,
  version,
  previous,
  className,
}: AgreementDocumentProps) {
  const t = useT();
  const id = `agr-${version.versionNo}`;
  const hoursChanged = previous && previous.hoursPerWeek !== version.hoursPerWeek;
  const lines = recognitionLines(version.recognition, t);
  return (
    <article
      aria-label={t("Research Agreement")}
      className={cn(
        "flex flex-col gap-6 rounded-card border border-border bg-surface p-6 shadow-card md:p-8",
        className,
      )}
    >
      <header className="flex flex-col gap-2 border-b-2 border-ink-navy pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-overline text-text-muted">{t("Research Agreement")}</span>
          <span className="font-mono text-mono text-text-muted">{agreement.code}</span>
        </div>
        <h2 className="text-h2">{agreement.project.title}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Badge status="active" icon={History}>
            {t("Version {version}", { version: version.versionNo })}
          </Badge>
          {agreement.needTitle && (
            <span className="text-body-sm text-text-muted">{agreement.needTitle}</span>
          )}
        </div>
      </header>

      <section aria-label={t("Parties")} className="grid gap-4 sm:grid-cols-2">
        {(
          [
            ["Project owner", agreement.owner],
            ["Student", agreement.student],
          ] as const
        ).map(([label, person]) => (
          <div key={label} className="flex flex-col gap-1">
            <span className="text-caption text-text-muted">{t(label)}</span>
            <span className="text-body-sm font-semibold">{person.name}</span>
            {personLine(person, t) && (
              <span className="text-body-sm text-text-muted">{personLine(person, t)}</span>
            )}
          </div>
        ))}
      </section>

      <Section id={`${id}-roles`} title={t("1. Contributor roles (CRediT)")}>
        <div className="overflow-x-auto rounded-control border border-border">
          <table className="w-full border-collapse text-left text-body-sm">
            <thead className="bg-canvas text-caption text-text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  {t("CRediT role")}
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  {t("Degree")}
                </th>
              </tr>
            </thead>
            <tbody>
              {version.roles.map(({ role, degree }) => (
                <tr key={role} className="border-t border-border">
                  <th scope="row" className="px-4 py-3 font-medium">
                    {t(roleLabel(role))}
                  </th>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-2">
                      <DegreeDot degree={degree} />
                      {t(degreeLabels[degree])}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id={`${id}-time`} title={t("2. Time and period")}>
        <dl className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-x-4 gap-y-3 text-body-sm">
          <dt className="text-text-muted">{t("Weekly hours")}</dt>
          <dd className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{formatWeeklyHours(version.hoursPerWeek)}</span>
            {hoursChanged && (
              <span className="rounded-control bg-verified-bg px-1.5 py-0.5 text-caption text-verified">
                {t("Changed in v{version}, was {hours}", {
                  version: version.versionNo,
                  hours: formatWeeklyHours(previous.hoursPerWeek),
                })}
              </span>
            )}
          </dd>
          <dt className="text-text-muted">{t("Period")}</dt>
          <dd>
            {t("{range} ({count} weeks)", {
              range: formatDateRange(version.startDate, version.endDate),
              count: version.weekCount,
            })}
          </dd>
          <dt className="text-text-muted">{t("Logging")}</dt>
          <dd>{t("One entry per week, due Friday. The owner verifies within 7 days.")}</dd>
        </dl>
      </Section>

      <Section id={`${id}-recognition`} title={t("3. Recognition")}>
        {lines.length ? (
          <ul className="flex list-disc flex-col gap-1 pl-5 text-body-sm">
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : (
          <p className="text-body-sm text-text-muted">{t("No recognition agreed yet.")}</p>
        )}
      </Section>

      <Section id={`${id}-privacy`} title={t("4. Records and privacy")}>
        <p className="text-body-sm">
          {t(
            "Verified entries are signed by PaperHouse and may appear on the student's public portfolio only if the student chooses. Edits after verification create a new version. Informant data stays with the project owner.",
          )}
        </p>
      </Section>

      <Approvals version={version} />
    </article>
  );
}
