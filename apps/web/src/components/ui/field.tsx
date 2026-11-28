"use client";

import { CircleX } from "lucide-react";
import { Slot } from "radix-ui";
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n/i18n";

type FieldProps = {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  counter?: ReactNode;
  required?: boolean;
  id?: string;
  className?: string;
  children: ReactNode;
};

export function RequiredMark() {
  return (
    <span aria-hidden data-required-mark className="ml-0.5 text-returned after:content-['*']" />
  );
}

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  const t = useT();
  return (
    <p id={id} className="flex items-start gap-1.5 text-body-sm text-returned">
      <CircleX aria-hidden size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />
      <span>{typeof children === "string" ? t(children) : children}</span>
    </p>
  );
}

export function Field({
  label,
  hint,
  error,
  counter,
  required,
  id,
  className,
  children,
}: FieldProps) {
  const t = useT();
  const autoId = useId();
  const controlId = id ?? autoId;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={controlId} className="text-body-sm font-medium text-text">
        {label}
        {required && <RequiredMark />}
      </label>
      <Slot.Root
        id={controlId}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        aria-required={required || undefined}
      >
        {children}
      </Slot.Root>
      {error && <FieldError id={errorId}>{error}</FieldError>}
      {(hint || counter) && (
        <div className="flex items-start justify-between gap-3 text-body-sm text-text-muted">
          {hint ? <p id={hintId}>{typeof hint === "string" ? t(hint) : hint}</p> : <span />}
          {counter && <span className="shrink-0 font-mono text-mono">{counter}</span>}
        </div>
      )}
    </div>
  );
}
