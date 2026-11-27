import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ProjectBody } from "@/components/domain/project-body";
import { ShareButton } from "@/features/projects/share-button";
import { StudentRedirect } from "@/features/projects/student-redirect";
import { serverApi } from "@/lib/api/server";
import { ProjectLoading, PublicProjectBanner } from "./public-project-parts";

async function getProject(slug: string) {
  const { data, response } = await serverApi().GET("/public/projects/{slug}", {
    params: { path: { slug } },
  });
  if (response.status === 404 || response.status === 422) notFound();
  if (!data) throw new Error(`GET /public/projects/${slug} answered ${response.status}`);
  return data.data;
}

export async function generateMetadata({
  params,
}: PageProps<"/projects/[slug]">): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const { data } = await serverApi().GET("/public/projects/{slug}", { params: { path: { slug } } });
  return { title: data ? `${data.data.title} · PaperHouse` : "Project not found · PaperHouse" };
}

async function PublicProject({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const project = await getProject(slug);
  return (
    <>
      <PublicProjectBanner slug={project.slug} />
      <StudentRedirect slug={project.slug} />
      <main id="main" className="mx-auto w-full max-w-content px-4 pt-10 pb-20 md:px-6">
        <ProjectBody project={project} mode="public" headerActions={<ShareButton />} />
      </main>
    </>
  );
}

export default function PublicProjectPage({ params }: PageProps<"/projects/[slug]">) {
  return (
    <Suspense fallback={<ProjectLoading />}>
      <PublicProject params={params} />
    </Suspense>
  );
}
