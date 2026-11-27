import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectWizard } from "@/features/projects/project-wizard";

export const instant = false;

export const metadata: Metadata = { title: "Post a need · PaperHouse" };

export default function NewProjectPage() {
  return (
    <Suspense>
      <ProjectWizard />
    </Suspense>
  );
}
