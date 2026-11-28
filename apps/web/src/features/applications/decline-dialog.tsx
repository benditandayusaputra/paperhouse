"use client";

import { CircleX } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/domain/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/i18n/i18n";

export const declineReasonMax = 500;

export function declineReasonProblem(reason: string) {
  const length = reason.trim().length;
  return length < 5 || length > declineReasonMax
    ? "Write a reason between 5 and 500 characters."
    : null;
}

type DeclineDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description: ReactNode;
  pending?: boolean;
  onConfirm: (reason: string) => void;
};

export function DeclineDialog({
  open,
  onOpenChange,
  title,
  description,
  pending,
  onConfirm,
}: DeclineDialogProps) {
  const t = useT();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const change = (next: boolean) => {
    if (!next) {
      setReason("");
      setError(null);
    }
    onOpenChange(next);
  };

  const confirm = () => {
    const problem = declineReasonProblem(reason);
    setError(problem);
    if (!problem) onConfirm(reason.trim());
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={change}
      icon={CircleX}
      title={title}
      description={description}
      confirmLabel={t("Decline")}
      onConfirm={confirm}
      pending={pending}
    >
      <Field
        label={t("Reason")}
        required
        hint={t("The student sees this reason.")}
        error={error ?? undefined}
        counter={`${reason.length} / ${declineReasonMax}`}
      >
        <Textarea
          rows={3}
          maxLength={declineReasonMax}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
    </ConfirmDialog>
  );
}
