import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ProjectBody } from "@/components/domain/project-body";
import { ShareButton } from "@/features/projects/share-button";
import { PreviewBar, StudentRedirect } from "@/features/projects/student-redirect";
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
  const [{ data }, config] = await Promise.all([
    serverApi().GET("/public/projects/{slug}", { params: { path: { slug } } }),
    serverApi().GET("/config"),
  ]);
  if (!data) return { title: "Project not found · PaperHouse" };
  const project = data.data;
  const base = config.data?.data.appBaseUrl;
  const description = project.abstract.slice(0, 200) || undefined;
  return {
    title: `${project.title} · PaperHouse`,
    description,
    openGraph: {
      title: project.title,
      description,
      type: "website",
      ...(base ? { url: `${base}/projects/${project.slug}` } : {}),
      ...(project.coverUrl && base ? { images: [{ url: `${base}${project.coverUrl}` }] } : {}),
    },
    twitter: { card: project.coverUrl ? "summary_large_image" : "summary" },
  };
}

async function PublicProject({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const project = await getProject(slug);
  return (
    <>
      <Suspense>
        <PreviewBar projectId={project.id} ownerId={project.owner.id} />
        <StudentRedirect slug={project.slug} projectId={project.id} ownerId={project.owner.id} />
      </Suspense>
      <PublicProjectBanner slug={project.slug} />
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
