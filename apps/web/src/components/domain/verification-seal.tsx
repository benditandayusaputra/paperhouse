"use client";

import { Ban, BadgeCheck, CircleX, Signature, type LucideIcon } from "lucide-react";
import { useT } from "@/i18n/i18n";
import { formatDate, shortHash } from "@/lib/format";
import { cn } from "@/lib/cn";

export type SealVariant = "signed" | "valid" | "notValid" | "revoked";
export type SealSize = "sm" | "md" | "lg";

const variants: Record<
  SealVariant,
  { icon: LucideIcon; label: string; ring: string; paper: string }
> = {
  signed: {
    icon: Signature,
    label: "Verified by PaperHouse",
    ring: "border-paper-blue text-paper-blue",
    paper: "bg-blue-50",
  },
  valid: {
    icon: BadgeCheck,
    label: "Valid record",
    ring: "border-verified text-verified",
    paper: "bg-verified-bg",
  },
  notValid: {
    icon: CircleX,
    label: "Not valid",
    ring: "border-returned text-returned",
    paper: "bg-returned-bg",
  },
  revoked: {
    icon: Ban,
    label: "Revoked",
    ring: "border-returned text-returned",
    paper: "bg-returned-bg",
  },
};

const sizes: Record<SealSize, { outer: string; icon: number }> = {
  sm: { outer: "size-12 p-1", icon: 20 },
  md: { outer: "size-20 p-2", icon: 28 },
  lg: { outer: "size-28 p-3", icon: 40 },
};

type VerificationSealProps = {
  variant?: SealVariant;
  size?: SealSize;
  icon?: LucideIcon;
  className?: string;
};

export function VerificationSeal({
  variant = "signed",
  size = "md",
  icon,
  className,
}: VerificationSealProps) {
  const t = useT();
  const { label, ring, paper } = variants[variant];
  const Icon = icon ?? variants[variant].icon;
  const dims = sizes[size];
  return (
    <span
      role={icon ? undefined : "img"}
      aria-label={icon ? undefined : t(label)}
      aria-hidden={icon ? true : undefined}
      data-variant={variant}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full border-2 border-dashed bg-surface",
        ring,
        dims.outer,
        className,
      )}
    >
      <span
        className={cn(
          "flex size-full items-center justify-center rounded-full border border-current/30",
          paper,
        )}
      >
        <Icon aria-hidden size={dims.icon} strokeWidth={1.75} />
      </span>
    </span>
  );
}

type SealBlockProps = {
  signedAt: string;
  hash?: string;
  variant?: SealVariant;
  size?: SealSize;
  className?: string;
};

export function SealBlock({
  signedAt,
  hash,
  variant = "signed",
  size = "md",
  className,
}: SealBlockProps) {
  const t = useT();
  return (
    <div className={cn("flex items-center gap-4", className)}>
      <VerificationSeal variant={variant} size={size} />
      <div className="flex flex-col gap-1">
        <span className="text-body-sm font-semibold text-ink-navy">
          {t("Verified by PaperHouse")}
        </span>
        <span className="text-body-sm text-text-muted">
          {t("Signed {date}", { date: formatDate(signedAt) })}
        </span>
        {hash && <span className="font-mono text-mono text-ink-navy">{shortHash(hash)}</span>}
      </div>
    </div>
  );
}
