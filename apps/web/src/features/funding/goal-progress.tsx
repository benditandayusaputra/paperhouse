"use client";

import { Chip } from "@/components/ui/chip";
import { useT, type T } from "@/i18n/i18n";
import { formatRupiah } from "@/lib/format";
import { barPercent, type FundingGoal } from "./model";

export function SimulationLabel() {
  const t = useT();
  return (
    <Chip variant="simulation" className="h-auto min-h-8 py-1 whitespace-normal">
      {t("Simulation: no real money moves")}
    </Chip>
  );
}

export function ProgressBar({ goal }: { goal: FundingGoal }) {
  const t = useT();
  const width = barPercent(goal.percent);
  return (
    <div
      role="progressbar"
      aria-label={t("Funding progress")}
      aria-valuenow={width}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuetext={t("{percent}% of the target", { percent: goal.percent })}
      className="h-2 overflow-hidden rounded-full bg-draft-bg"
    >
      <div
        className="h-full rounded-full bg-paper-blue transition-[width] ease-standard motion-reduce:transition-none"
        style={{ width: `${width}%` }}
      />
    </div>
  );
}

export function supportersText(t: T, count: number) {
  return count === 1 ? t("{count} supporter", { count }) : t("{count} supporters", { count });
}

export function GoalProgress({ goal }: { goal: FundingGoal }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-2">
      <ProgressBar goal={goal} />
      <div className="flex flex-wrap items-center justify-between gap-2 text-body-sm">
        <span>
          <span className="font-semibold text-ink-navy">{formatRupiah(goal.pledged)}</span>{" "}
          <span className="text-text-muted">
            {t("of {target}", { target: formatRupiah(goal.targetAmount) })}
          </span>
        </span>
        <span className="text-text-muted">{supportersText(t, goal.supporters)}</span>
      </div>
    </div>
  );
}
