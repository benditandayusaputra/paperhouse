import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectWizard } from "@/features/projects/project-wizard";

export const instant = false;

export const metadata: Metadata = { title: "Post a need · PaperHouse" };

export default function EditProjectPage() {
  return (
    <Suspense>
      <ProjectWizard />
    </Suspense>
  );
}
