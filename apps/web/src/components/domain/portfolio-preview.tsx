"use client";

import { useT } from "@/i18n/i18n";
import type { Schemas } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatHours } from "@/lib/format";
import { CreditRoleChip } from "./credit-role-chip";
import { recordSurface } from "./record-card";
import { Stat } from "./stat-card";
import { VerificationSeal } from "./verification-seal";

type PublicPortfolio = Schemas["PublicPortfolio"];

export function studentLine(student: PublicPortfolio["student"]) {
  return [student.program, student.semester && `Semester ${student.semester}`]
    .filter(Boolean)
    .join(" · ");
}

export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

export function PortfolioPreview({
  portfolio,
  className,
}: {
  portfolio: PublicPortfolio;
  className?: string;
}) {
  const t = useT();
  const { student, totals } = portfolio;
  return (
    <div className={cn(recordSurface, "flex flex-col gap-3 p-5", className)}>
      <div className="flex items-start justify-between gap-3 pr-4">
        <div className="flex flex-col">
          <span className="text-h3 text-ink-navy">{student.name}</span>
          <span className="text-body-sm text-text-muted">{studentLine(student)}</span>
        </div>
        <VerificationSeal size="sm" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Stat
          reverse
          label={totals.projects === 1 ? t("Project") : t("Projects")}
          value={totals.projects}
        />
        <Stat reverse label={t("Verified")} value={formatHours(totals.minutes)} />
        <Stat reverse label={t("Roles")} value={totals.roles} />
      </div>
      {portfolio.projects.map((project) => (
        <div key={project.title} className="flex flex-col gap-3 border-t border-border pt-3">
          <span className="text-body-sm font-semibold text-ink-navy">{project.title}</span>
          <div className="flex flex-wrap gap-2">
            {project.agreement.roles?.map((r) => (
              <CreditRoleChip key={r.role} role={r.role} degree={r.degree} />
            ))}
          </div>
          <span className="text-caption text-text-muted">
            {t(project.entries.length === 1 ? "{count} entry" : "{count} entries", {
              count: project.entries.length,
            })}{" "}
            · {t("Verified by {name}", { name: project.owner.name })}
          </span>
        </div>
      ))}
    </div>
  );
}
