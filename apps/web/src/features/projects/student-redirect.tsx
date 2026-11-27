"use client";

import { Eye } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useSession } from "@/features/me/queries";
import { useT } from "@/i18n/i18n";
import type { Me } from "@/lib/api/types";

export function isStudentView(me: Me | undefined) {
  return Boolean(me?.capabilities.student && me.lastView === "student");
}

type Viewer = { slug: string; projectId: string; ownerId: string };

export function signedInProjectHref(me: Me | undefined, { slug, projectId, ownerId }: Viewer) {
  if (me?.id === ownerId) return `/owner/projects/${projectId}`;
  if (isStudentView(me)) return `/student/projects/${slug}`;
  return null;
}

export function StudentRedirect(viewer: Viewer) {
  const router = useRouter();
  const me = useSession();
  const preview = useSearchParams().get("preview") === "1";
  const target = preview ? null : signedInProjectHref(me.data ?? undefined, viewer);
  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);
  return null;
}

export function PreviewBar({ projectId, ownerId }: { projectId: string; ownerId: string }) {
  const t = useT();
  const me = useSession();
  const preview = useSearchParams().get("preview") === "1";
  if (!preview || me.data?.id !== ownerId) return null;
  return (
    <div className="border-b border-border bg-blue-50">
      <div className="mx-auto flex max-w-content flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-6">
        <span className="flex items-center gap-2 text-body-sm text-ink-navy">
          <Eye aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
          {t("Public preview. This is what visitors see.")}
        </span>
        <Button asChild size="sm">
          <Link href={`/owner/projects/${projectId}`}>{t("Back to the project")}</Link>
        </Button>
      </div>
    </div>
  );
}
