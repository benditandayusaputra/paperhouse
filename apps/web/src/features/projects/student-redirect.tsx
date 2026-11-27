"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useMe } from "@/features/me/queries";
import type { Me } from "@/lib/api/types";

export function isStudentView(me: Me | undefined) {
  return Boolean(me?.capabilities.student && me.lastView === "student");
}

export function StudentRedirect({ slug }: { slug: string }) {
  const router = useRouter();
  const me = useMe();
  const student = isStudentView(me.data);
  useEffect(() => {
    if (student) router.replace(`/student/projects/${slug}`);
  }, [student, slug, router]);
  return null;
}
