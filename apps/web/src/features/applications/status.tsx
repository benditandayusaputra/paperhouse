import { Bookmark, CircleCheck, CircleX, Send, UserRoundX, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Badge, type BadgeStatus } from "@/components/ui/badge";
import { useT } from "@/i18n/i18n";
import { cn } from "@/lib/cn";
import type { ApplicationStatus } from "./queries";

export const applicationStatuses: Record<
  ApplicationStatus,
  { label: string; tone: BadgeStatus; icon: LucideIcon; guide: string }
> = {
  submitted: { label: "Submitted", tone: "active", icon: Send, guide: "The owner has it." },
  shortlisted: {
    label: "Shortlisted",
    tone: "pending",
    icon: Bookmark,
    guide: "On the short list.",
  },
  accepted: {
    label: "Accepted",
    tone: "verified",
    icon: CircleCheck,
    guide: "Agreement comes next.",
  },
  declined: { label: "Declined", tone: "returned", icon: CircleX, guide: "Not this time." },
  withdrawn: { label: "Withdrawn", tone: "draft", icon: UserRoundX, guide: "You withdrew it." },
};

export function ApplicationStatusBadge({
  status,
  children,
}: {
  status: ApplicationStatus;
  children?: ReactNode;
}) {
  const t = useT();
  const config = applicationStatuses[status];
  return (
    <Badge status={config.tone} icon={config.icon}>
      {children ?? t(config.label)}
    </Badge>
  );
}

export type TimelineItem = {
  label: string;
  at?: string;
  hint?: string;
  state: "done" | "ok" | "bad" | "upcoming";
};

const dotClass: Record<TimelineItem["state"], string> = {
  done: "border-paper-blue bg-paper-blue",
  ok: "border-verified bg-verified",
  bad: "border-returned bg-returned",
  upcoming: "border-border bg-surface",
};

export function ApplicationTimeline({ items }: { items: TimelineItem[] }) {
  const t = useT();
  return (
    <ol className="flex flex-col">
      {items.map((item, i) => (
        <li key={`${item.label}-${i}`} className="relative flex gap-3 pb-4 last:pb-0">
          {i < items.length - 1 && (
            <span aria-hidden className="absolute top-4 bottom-0 left-[5px] w-0.5 bg-border" />
          )}
          <span
            aria-hidden
            className={cn(
              "relative mt-1 size-3 shrink-0 rounded-full border-2",
              dotClass[item.state],
            )}
          />
          <div className="flex min-w-0 grow flex-col gap-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={cn(
                  "text-body-sm font-medium",
                  item.state === "upcoming" && "text-text-muted",
                  item.state === "ok" && "font-semibold text-verified",
                  item.state === "bad" && "text-returned",
                )}
              >
                {t(item.label)}
              </span>
              {item.at && <span className="text-caption text-text-muted">{item.at}</span>}
            </div>
            {item.hint && <span className="text-body-sm text-text-muted">{t(item.hint)}</span>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function stepState(status: ApplicationStatus): TimelineItem["state"] {
  if (status === "accepted") return "ok";
  if (status === "declined") return "bad";
  return "done";
}

export function DeclineReasonNote({ label, reason }: { label: string; reason: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-control border border-border bg-canvas p-3">
      <span className="text-caption text-text-muted">{label}</span>
      <p className="text-body-sm break-words whitespace-pre-line">{reason}</p>
    </div>
  );
}
