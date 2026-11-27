"use client";

import { Paperclip, Upload, X } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { FieldError } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { useT } from "@/i18n/i18n";
import type { Schemas } from "@/lib/api/types";
import { cn } from "@/lib/cn";

const maxBytes = 10 * 1024 * 1024;
const accept = ".pdf,.csv,.png,.jpg,.jpeg,.md,.txt";

export function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1000))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function FileRow({
  file,
  isNew,
}: {
  file: Pick<Schemas["FileMeta"], "name" | "sizeBytes">;
  isNew?: boolean;
}) {
  const t = useT();
  return (
    <div className="flex items-center gap-2 rounded-control border border-border bg-surface px-3 py-2 text-body-sm">
      <Paperclip aria-hidden size={16} strokeWidth={1.75} className="shrink-0 text-text-muted" />
      <span className="min-w-0 grow truncate">{file.name}</span>
      <span className="shrink-0 text-caption text-text-muted">{formatBytes(file.sizeBytes)}</span>
      {isNew && <Badge status="active">{t("New")}</Badge>}
    </div>
  );
}

type EvidencePickerProps = {
  file: File | null;
  onFileChange: (file: File | null) => void;
  className?: string;
};

export function EvidencePicker({ file, onFileChange, className }: EvidencePickerProps) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  if (file) {
    return (
      <div className={cn("flex items-center gap-2", className)}>
        <div className="min-w-0 grow">
          <FileRow file={{ name: file.name, sizeBytes: file.size }} isNew />
        </div>
        <IconButton
          aria-label={t("Remove {name}", { name: file.name })}
          onClick={() => onFileChange(null)}
        >
          <X aria-hidden strokeWidth={1.75} />
        </IconButton>
      </div>
    );
  }
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label className="flex min-h-16 cursor-pointer items-center justify-center gap-3 rounded-control border border-dashed border-border bg-canvas px-4 py-3 text-center text-body-sm text-text-muted hover:border-paper-blue has-focus-visible:outline-2 has-focus-visible:outline-paper-blue">
        <input
          type="file"
          accept={accept}
          className="sr-only"
          onChange={(e) => {
            const next = e.target.files?.[0] ?? null;
            e.target.value = "";
            if (next && next.size > maxBytes) {
              setError("Choose a file up to 10 MB.");
              return;
            }
            setError(null);
            onFileChange(next);
          }}
        />
        <Upload aria-hidden size={20} strokeWidth={1.75} className="shrink-0 text-paper-blue" />
        <span>
          <span className="font-medium text-paper-blue">{t("Attach proof")}</span>{" "}
          {t("such as notes, a CSV or a chart. Up to 10 MB.")}
        </span>
      </label>
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}
