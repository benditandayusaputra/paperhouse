import type { Metadata } from "next";
import { Suspense } from "react";
import { MyProjects } from "@/features/projects/my-projects";

export const instant = false;

export const metadata: Metadata = { title: "My projects · PaperHouse" };

export default function MyProjectsPage() {
  return (
    <Suspense>
      <MyProjects />
    </Suspense>
  );
}
