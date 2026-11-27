"use client";

import { CreditRoleChip } from "./credit-role-chip";
import { creditRoleKeys, creditRoles as creditRoleInfo } from "./credit";
import {
  Box,
  CalendarDays,
  MessageSquareText,
  PiggyBank,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import type { Schemas } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { useT, type T } from "@/i18n/i18n";
import { translate } from "@/i18n/translate";
import { formatDate, formatRupiah } from "@/lib/format";
import { ProjectCover } from "./project-cover";

export type NeedType = Schemas["NeedType"];
export type CreditRoleKey = Schemas["CreditRoleKey"];
export type NeedView = Omit<Schemas["NeedInput"], "source"> & {
  filledSlots?: number;
  informantConsented?: number;
  resourceQtyOffered?: number;
};

export const creditRoles = creditRoleKeys.map((key) => ({ key, ...creditRoleInfo[key] }));

export const needTypes: { type: NeedType; label: string; hint: string; icon: LucideIcon }[] = [
  { type: "assistant", label: "Assistant", hint: "Students who do the work", icon: UserCheck },
  { type: "informant", label: "Informant", hint: "People you interview", icon: MessageSquareText },
  { type: "funds", label: "Funds", hint: "Simulated pledges", icon: PiggyBank },
  { type: "resources", label: "Resources", hint: "Tools and equipment", icon: Box },
];

const workModes = { onsite: "Onsite", remote: "Remote", both: "Onsite and remote" } as const;
const informantModes = {
  online: "Online",
  onsite: "At campus",
  both: "Online or at campus",
} as const;

const en: T = (key, vars) => translate("en", key, vars);

export function creditRoleLabel(key: CreditRoleKey, t: T = en) {
  const label = creditRoles.find((role) => role.key === key)?.label;
  return label ? t(label) : key;
}

export function needMeta(need: NeedView, t: T = en) {
  switch (need.type) {
    case "assistant": {
      const weeks = need.durationWeeks;
      return [
        need.hoursPerWeek ? t("{hours} h/week", { hours: need.hoursPerWeek }) : null,
        weeks
          ? weeks === 1
            ? t("{count} week", { count: weeks })
            : t("{count} weeks", { count: weeks })
          : null,
        need.workMode ? t(workModes[need.workMode]) : null,
      ]
        .filter(Boolean)
        .join(" · ");
    }
    case "informant":
      return [
        need.sessionMinutes
          ? t("One {minutes}-minute interview each", { minutes: need.sessionMinutes })
          : null,
        need.informantMode ? t(informantModes[need.informantMode]) : null,
      ]
        .filter(Boolean)
        .join(" · ");
    case "funds":
      return need.fundsTarget
        ? t("Target {amount}", { amount: formatRupiah(need.fundsTarget) })
        : "";
    case "resources":
      return need.resourceQtyNeeded
        ? t("{needed} needed · {offered} offered", {
            needed: need.resourceQtyNeeded,
            offered: need.resourceQtyOffered ?? 0,
          })
        : "";
  }
}

export function needAvailability(need: NeedView, t: T = en) {
  if (need.type === "assistant" && need.slots) {
    const count = need.slots - (need.filledSlots ?? 0);
    return count === 1 ? t("{count} slot open", { count }) : t("{count} slots open", { count });
  }
  if (need.type === "informant" && need.informantTarget) {
    return t("{open} of {total} open", {
      open: need.informantTarget - (need.informantConsented ?? 0),
      total: need.informantTarget,
    });
  }
  return null;
}

export function NeedTypeChip({ type, className }: { type: NeedType; className?: string }) {
  const t = useT();
  const config = needTypes.find((item) => item.type === type) ?? needTypes[0];
  const Icon = config.icon;
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-full bg-blue-50 px-2 text-caption whitespace-nowrap text-paper-blue",
        className,
      )}
    >
      <Icon aria-hidden size={16} strokeWidth={1.75} className="shrink-0" />
      {t(config.label)}
    </span>
  );
}

type NeedCardProps = {
  need: NeedView;
  project: { title: string; coverUrl?: string };
  owner: { name: string };
  matchPercent?: number;
  href?: string;
  headingLevel?: "h2" | "h3";
  actions?: ReactNode;
  className?: string;
};

export function NeedCard({
  need,
  project,
  owner,
  matchPercent,
  href,
  headingLevel: Heading = "h2",
  actions,
  className,
}: NeedCardProps) {
  const t = useT();
  const availability = needAvailability(need, t);
  const meta = needMeta(need, t);
  const roles = need.type === "assistant" ? (need.creditRoles ?? []) : [];
  return (
    <Card
      variant={need.type === "assistant" ? "raised" : "flat"}
      className={cn("flex flex-col gap-4", className)}
      role="article"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 max-w-full grow items-start gap-3">
          <ProjectCover
            title={project.title}
            url={project.coverUrl}
            className="size-14 shrink-0 [&_span]:text-body"
          />
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <NeedTypeChip type={need.type} />
              {availability && <span className="text-caption text-text-muted">{availability}</span>}
            </div>
            <Heading className="text-h3 break-words">
              {href ? (
                <Link href={href} className="text-ink-navy hover:underline">
                  {need.title}
                </Link>
              ) : (
                need.title
              )}
            </Heading>
            <span className="text-body-sm break-words text-text-muted">
              {project.title} · {owner.name}
            </span>
          </div>
        </div>
        {matchPercent !== undefined && (
          <Chip variant="match">{t("{percent}% skill match", { percent: matchPercent })}</Chip>
        )}
      </div>
      {(roles.length > 0 || meta) && (
        <div className="flex flex-wrap items-center gap-2">
          {roles.map((role) => (
            <Chip key={role}>{creditRoleLabel(role, t)}</Chip>
          ))}
          {meta && <span className="text-body-sm text-text-muted">{meta}</span>}
        </div>
      )}
      {(need.applyBy || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {need.applyBy ? (
            <span className="flex items-center gap-2 text-body-sm text-text-muted">
              <CalendarDays aria-hidden size={16} strokeWidth={1.75} />
              {t("Apply by {date}", { date: formatDate(need.applyBy) })}
            </span>
          ) : (
            <span />
          )}
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
    </Card>
  );
}

export { CreditRoleChip };
