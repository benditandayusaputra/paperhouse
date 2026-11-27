"use client";

import { Tooltip } from "radix-ui";
import { Chip } from "@/components/ui/chip";
import { useT } from "@/i18n/i18n";
import { cn } from "@/lib/cn";
import { creditRoles, degreeLabels, roleLabel, type CreditRole, type Degree } from "./credit";

const dotClasses: Record<Degree, string> = {
  lead: "bg-ink-navy",
  equal: "bg-paper-blue",
  supporting: "bg-mist",
};

export function DegreeDot({ degree, className }: { degree: Degree; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("size-2.5 shrink-0 rounded-full", dotClasses[degree], className)}
    />
  );
}

export function DegreeLabel({ degree }: { degree: Degree }) {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-2">
      <DegreeDot degree={degree} />
      {t(degreeLabels[degree])}
    </span>
  );
}

type CreditRoleChipProps = {
  role: CreditRole;
  degree?: Degree;
  showDegree?: boolean;
  className?: string;
};

export function CreditRoleChip({
  role,
  degree,
  showDegree = false,
  className,
}: CreditRoleChipProps) {
  const t = useT();
  const definition = creditRoles[role]?.definition;
  return (
    <Tooltip.Provider delayDuration={200}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <Chip tabIndex={0} className={cn("cursor-default", className)}>
            {degree && <DegreeDot degree={degree} />}
            {t(roleLabel(role))}
            {showDegree && degree && (
              <span className="text-caption text-text-muted">{t(degreeLabels[degree])}</span>
            )}
          </Chip>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            sideOffset={6}
            className="z-50 max-w-64 rounded-control bg-nav px-3 py-2 text-body-sm text-on-nav shadow-modal"
          >
            {definition && t(definition)}
            <Tooltip.Arrow className="fill-ink-navy" />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
