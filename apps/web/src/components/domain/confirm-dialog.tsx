"use client";

import type { LucideIcon } from "lucide-react";
import { AlertDialog } from "radix-ui";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/i18n";
import { cn } from "@/lib/cn";

type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  icon: LucideIcon;
  title: ReactNode;
  description: ReactNode;
  confirmLabel: ReactNode;
  onConfirm: () => void;
  pending?: boolean;
  tone?: "destructive" | "primary";
  error?: ReactNode;
  children?: ReactNode;
};

export function ConfirmDialog({
  open,
  onOpenChange,
  icon: Icon,
  title,
  description,
  confirmLabel,
  onConfirm,
  pending,
  tone = "destructive",
  error,
  children,
}: ConfirmDialogProps) {
  const t = useT();
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-scrim/40" />
        <AlertDialog.Content className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md flex-col gap-4 rounded-sheet bg-surface p-6 shadow-modal md:top-1/2 md:bottom-auto md:-translate-y-1/2">
          <div className="flex items-center gap-3">
            <span
              className={cn(
                "flex size-10 shrink-0 items-center justify-center rounded-control",
                tone === "destructive"
                  ? "bg-returned-bg text-returned"
                  : "bg-blue-50 text-paper-blue",
              )}
            >
              <Icon aria-hidden size={20} strokeWidth={1.75} />
            </span>
            <AlertDialog.Title className="text-h3 text-ink-navy">{title}</AlertDialog.Title>
          </div>
          <AlertDialog.Description className="text-body-sm text-text-muted">
            {description}
          </AlertDialog.Description>
          {children}
          {error}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialog.Cancel asChild>
              <Button variant="tertiary">{t("Cancel")}</Button>
            </AlertDialog.Cancel>
            <Button variant={tone} loading={pending} onClick={onConfirm}>
              <Icon aria-hidden size={20} strokeWidth={1.75} />
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
