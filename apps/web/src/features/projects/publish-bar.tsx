"use client";

import { Megaphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/i18n";
import { cn } from "@/lib/cn";
import { usePublishProject, type OwnerProject } from "./queries";

export function usePublishAction(project: OwnerProject) {
  const router = useRouter();
  const mutation = usePublishProject(project.id);
  const publish = () =>
    mutation.mutate(undefined, {
      onSuccess: () => router.push(`/owner/projects/${project.id}/edit?step=3`),
    });
  return { mutation, publish };
}

export type PublishAction = ReturnType<typeof usePublishAction>;

export function useScrolledPast(target: RefObject<HTMLElement | null>) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const node = target.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => setPast(!entry.isIntersecting && entry.boundingClientRect.top < 0),
      { rootMargin: "-64px 0px 0px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [target]);
  return past;
}

export function PublishBar({
  project,
  action,
  visible,
}: {
  project: OwnerProject;
  action: PublishAction;
  visible: boolean;
}) {
  const t = useT();
  const count = project.needs.length;
  return (
    <div
      role="region"
      aria-label={t("Publish project")}
      inert={!visible}
      data-visible={visible}
      className={cn(
        "fixed inset-x-0 top-14 z-20 border-b border-border bg-surface shadow-card transition-[translate,opacity] duration-200 ease-standard motion-reduce:transition-none lg:top-bar lg:left-sidebar",
        visible ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-2 opacity-0",
      )}
    >
      <div className="mx-auto flex w-full max-w-content items-center gap-4 px-4 py-3 lg:px-8">
        <div className="flex min-w-0 grow flex-col">
          <span className="truncate text-body-sm font-semibold text-ink-navy">{project.title}</span>
          <span className="text-caption text-text-muted">
            {count === 1 ? t("{count} need", { count }) : t("{count} needs", { count })}
          </span>
        </div>
        <Button
          className="shrink-0"
          disabled={count === 0}
          loading={action.mutation.isPending}
          onClick={action.publish}
        >
          {!action.mutation.isPending && <Megaphone aria-hidden size={20} strokeWidth={1.75} />}
          {t("Publish project")}
        </Button>
      </div>
    </div>
  );
}
