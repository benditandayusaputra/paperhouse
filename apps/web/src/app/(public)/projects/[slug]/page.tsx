import { Globe } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ProjectBody } from "@/components/domain/project-body";
import { Skeleton } from "@/components/ui/skeleton";
import { ShareButton } from "@/features/projects/share-button";
import { StudentRedirect } from "@/features/projects/student-redirect";
import { serverApi } from "@/lib/api/server";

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
      <div className="dotgrid border-b border-border">
        <div className="mx-auto flex max-w-content flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-6">
          <span className="flex items-center gap-2 text-body-sm text-text-muted">
            <Globe aria-hidden size={20} strokeWidth={1.75} />
            Public project page. Anyone with the link can see what this project needs.
          </span>
          <span className="font-mono text-mono break-all text-text-muted">
            /projects/{project.slug}
          </span>
        </div>
      </div>
      <StudentRedirect slug={project.slug} />
      <main id="main" className="mx-auto w-full max-w-content px-4 pt-10 pb-20 md:px-6">
        <ProjectBody project={project} mode="public" headerActions={<ShareButton />} />
      </main>
    </>
  );
}

function Loading() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading project"
      className="mx-auto flex w-full max-w-content flex-col gap-4 px-4 pt-10 md:px-6"
    >
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-10 w-3/4" />
      <Skeleton className="h-96 w-full rounded-card" />
    </main>
  );
}

export default function PublicProjectPage({ params }: PageProps<"/projects/[slug]">) {
  return (
    <Suspense fallback={<Loading />}>
      <PublicProject params={params} />
    </Suspense>
  );
}
