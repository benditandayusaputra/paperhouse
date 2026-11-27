"use client";

import {
  Ban,
  BadgeCheck,
  CircleX,
  Clock,
  FilePen,
  Handshake,
  History,
  RotateCcw,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n/i18n";

const statuses = {
  verified: { label: "Verified", icon: BadgeCheck, className: "bg-verified-bg text-verified" },
  pending: { label: "Pending", icon: Clock, className: "bg-pending-bg text-pending" },
  returned: { label: "Returned", icon: RotateCcw, className: "bg-returned-bg text-returned" },
  draft: { label: "Draft", icon: FilePen, className: "bg-draft-bg text-draft" },
  active: { label: "Active", icon: Handshake, className: "bg-blue-50 text-paper-blue" },
  ended: { label: "Ended", icon: History, className: "bg-draft-bg text-draft" },
  notValid: { label: "Not valid", icon: CircleX, className: "bg-returned-bg text-returned" },
  revoked: { label: "Revoked", icon: Ban, className: "bg-returned-bg text-returned" },
  ai: { label: "AI-drafted", icon: Sparkles, className: "bg-ai-bg text-ai" },
  finalDay: {
    label: "Final Day",
    icon: Sparkles,
    className: "border border-dashed border-ai bg-surface text-ai",
  },
} satisfies Record<string, { label: string; icon: LucideIcon; className: string }>;

export type BadgeStatus = keyof typeof statuses;

type BadgeProps = ComponentProps<"span"> & { status: BadgeStatus; icon?: LucideIcon };

export function Badge({ status, icon, className, children, ...props }: BadgeProps) {
  const config = statuses[status];
  const Icon = icon ?? config.icon;
  const t = useT();
  return (
    <span
      data-status={status}
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-full px-2 text-caption whitespace-nowrap",
        config.className,
        className,
      )}
      {...props}
    >
      <Icon aria-hidden size={16} strokeWidth={1.75} className="shrink-0" />
      {children ?? t(config.label)}
    </span>
  );
}
