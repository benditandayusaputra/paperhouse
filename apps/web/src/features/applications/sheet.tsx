"use client";

import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import type { ReactNode } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { useT } from "@/i18n/i18n";

type SheetProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  leading?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
};

export function Sheet({
  open,
  onClose,
  title,
  description,
  leading,
  footer,
  children,
}: SheetProps) {
  const t = useT();
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-scrim/40" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-sheet bg-surface shadow-modal md:inset-y-0 md:right-0 md:left-auto md:max-h-none md:w-130 md:rounded-l-sheet md:rounded-tr-none">
          <span aria-hidden className="mx-auto mt-2 h-1 w-10 rounded-full bg-border md:hidden" />
          <div className="flex items-start justify-between gap-3 border-b border-border px-6 py-4">
            <div className="flex min-w-0 items-center gap-3">
              {leading}
              <div className="flex min-w-0 flex-col">
                <Dialog.Title className="text-h3 break-words text-ink-navy">{title}</Dialog.Title>
                {description ? (
                  <Dialog.Description className="text-body-sm text-text-muted">
                    {description}
                  </Dialog.Description>
                ) : (
                  <Dialog.Description className="sr-only">{title}</Dialog.Description>
                )}
              </div>
            </div>
            <Dialog.Close asChild>
              <IconButton aria-label={t("Close")}>
                <X aria-hidden strokeWidth={1.75} />
              </IconButton>
            </Dialog.Close>
          </div>
          <div className="flex min-h-0 grow flex-col gap-5 overflow-y-auto px-6 py-5">
            {children}
          </div>
          {footer && (
            <div className="flex flex-wrap items-center gap-2 border-t border-border px-6 py-4">
              {footer}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
