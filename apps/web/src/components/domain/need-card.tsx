import {
  Box,
  CalendarDays,
  MessageSquareText,
  PiggyBank,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { Tooltip } from "radix-ui";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import type { Schemas } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate, formatRupiah, formatWeeklyHours } from "@/lib/format";

export type NeedType = Schemas["NeedType"];
export type CreditRoleKey = Schemas["CreditRoleKey"];
export type NeedView = Omit<Schemas["NeedInput"], "source"> & {
  filledSlots?: number;
  informantConsented?: number;
  resourceQtyOffered?: number;
};

export const creditRoles: { key: CreditRoleKey; label: string; definition: string }[] = [
  {
    key: "conceptualization",
    label: "Conceptualization",
    definition: "Ideas; formulating research goals and aims.",
  },
  {
    key: "data_curation",
    label: "Data curation",
    definition: "Managing, cleaning and maintaining research data.",
  },
  {
    key: "formal_analysis",
    label: "Formal analysis",
    definition: "Applying statistical or computational techniques to data.",
  },
  {
    key: "funding_acquisition",
    label: "Funding acquisition",
    definition: "Securing the financial support for the project.",
  },
  {
    key: "investigation",
    label: "Investigation",
    definition: "Conducting the research, collecting data or evidence.",
  },
  { key: "methodology", label: "Methodology", definition: "Designing the methods and models." },
  {
    key: "project_administration",
    label: "Project administration",
    definition: "Managing and coordinating research activity.",
  },
  {
    key: "resources",
    label: "Resources",
    definition: "Providing materials, instruments, samples or tools.",
  },
  {
    key: "software",
    label: "Software",
    definition: "Programming and developing software or code.",
  },
  {
    key: "supervision",
    label: "Supervision",
    definition: "Oversight and mentorship of the research.",
  },
  {
    key: "validation",
    label: "Validation",
    definition: "Verifying that results are reproducible.",
  },
  {
    key: "visualization",
    label: "Visualization",
    definition: "Preparing figures and visual presentation of data.",
  },
  {
    key: "writing_original_draft",
    label: "Writing: original draft",
    definition: "Writing the first draft of the work.",
  },
  {
    key: "writing_review_editing",
    label: "Writing: review & editing",
    definition: "Critical review, commentary and revision.",
  },
];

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

export function creditRoleLabel(key: CreditRoleKey) {
  return creditRoles.find((role) => role.key === key)?.label ?? key;
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

export function needMeta(need: NeedView) {
  switch (need.type) {
    case "assistant":
      return [
        need.hoursPerWeek ? formatWeeklyHours(need.hoursPerWeek) : null,
        need.durationWeeks ? plural(need.durationWeeks, "week", "weeks") : null,
        need.workMode ? workModes[need.workMode] : null,
      ]
        .filter(Boolean)
        .join(" · ");
    case "informant":
      return [
        need.sessionMinutes ? `One ${need.sessionMinutes}-minute interview each` : null,
        need.informantMode ? informantModes[need.informantMode] : null,
      ]
        .filter(Boolean)
        .join(" · ");
    case "funds":
      return need.fundsTarget ? `Target ${formatRupiah(need.fundsTarget)}` : "";
    case "resources":
      return need.resourceQtyNeeded
        ? `${need.resourceQtyNeeded} needed · ${need.resourceQtyOffered ?? 0} offered`
        : "";
  }
}

export function needAvailability(need: NeedView) {
  if (need.type === "assistant" && need.slots) {
    return plural(need.slots - (need.filledSlots ?? 0), "slot open", "slots open");
  }
  if (need.type === "informant" && need.informantTarget) {
    return `${need.informantTarget - (need.informantConsented ?? 0)} of ${need.informantTarget} open`;
  }
  return null;
}

export function NeedTypeChip({ type, className }: { type: NeedType; className?: string }) {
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
      {config.label}
    </span>
  );
}

export function CreditRoleChip({ role }: { role: CreditRoleKey }) {
  const config = creditRoles.find((item) => item.key === role);
  return (
    <Tooltip.Provider delayDuration={200}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <Chip tabIndex={0} className="cursor-help">
            {config?.label ?? role}
          </Chip>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            sideOffset={6}
            className="z-50 max-w-64 rounded-control bg-ink-navy px-3 py-2 text-body-sm text-surface shadow-modal"
          >
            {config?.definition}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}

type NeedCardProps = {
  need: NeedView;
  project: { title: string };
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
  const availability = needAvailability(need);
  const meta = needMeta(need);
  const roles = need.type === "assistant" ? (need.creditRoles ?? []) : [];
  return (
    <Card
      variant={need.type === "assistant" ? "raised" : "flat"}
      className={cn("flex flex-col gap-4", className)}
      role="article"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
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
          <span className="text-body-sm text-text-muted">
            {project.title} · {owner.name}
          </span>
        </div>
        {matchPercent !== undefined && <Chip variant="match">{matchPercent}% skill match</Chip>}
      </div>
      {(roles.length > 0 || meta) && (
        <div className="flex flex-wrap items-center gap-2">
          {roles.map((role) => (
            <Chip key={role}>{creditRoleLabel(role)}</Chip>
          ))}
          {meta && <span className="text-body-sm text-text-muted">{meta}</span>}
        </div>
      )}
      {(need.applyBy || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {need.applyBy ? (
            <span className="flex items-center gap-2 text-body-sm text-text-muted">
              <CalendarDays aria-hidden size={16} strokeWidth={1.75} />
              Apply by {formatDate(need.applyBy)}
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
