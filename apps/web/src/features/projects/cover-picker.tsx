"use client";

import { ImagePlus } from "lucide-react";
import { useId } from "react";
import { ProjectCover } from "@/components/domain/project-cover";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { useT } from "@/i18n/i18n";
import { ApiError } from "@/lib/api/errors";
import { useRemoveCover, useSetCover, type OwnerProject } from "./queries";

export function CoverPicker({ project }: { project: OwnerProject }) {
  const t = useT();
  const inputId = useId();
  const setCover = useSetCover(project.id);
  const removeCover = useRemoveCover(project.id);
  const busy = setCover.isPending || removeCover.isPending;
  const error = setCover.error ?? removeCover.error;

  return (
    <div className="flex flex-col gap-3">
      <span className="text-body-sm font-medium">{t("Cover photo (optional)")}</span>
      <ProjectCover
        title={project.title}
        url={project.coverUrl}
        alt={t("Cover photo of {title}", { title: project.title })}
        className="aspect-[3/1] w-full max-w-2xl border border-border"
      />
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="secondary" size="sm">
          <label
            htmlFor={inputId}
            className="cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-paper-blue"
          >
            <ImagePlus aria-hidden size={16} strokeWidth={1.75} />
            {setCover.isPending
              ? t("Uploading…")
              : project.coverUrl
                ? t("Change cover")
                : t("Add a cover photo")}
            <input
              id={inputId}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) {
                  removeCover.reset();
                  setCover.mutate(file);
                }
              }}
            />
          </label>
        </Button>
        {project.coverUrl && (
          <Button
            type="button"
            variant="tertiary"
            size="sm"
            disabled={busy}
            onClick={() => {
              setCover.reset();
              removeCover.mutate();
            }}
          >
            {t("Remove cover")}
          </Button>
        )}
      </div>
      <p className="text-caption text-text-muted">
        {t(
          "PNG, JPG or WebP, shrunk before upload. Shown on the public page, Explore and link previews. Do not upload photos that show informants or respondent data.",
        )}
      </p>
      <div aria-live="polite">
        {error && (
          <FieldError>
            {error instanceof ApiError ? t(error.message) : t("Something went wrong. Try again.")}
          </FieldError>
        )}
      </div>
    </div>
  );
}
