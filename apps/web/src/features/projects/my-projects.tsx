"use client";

import { Ellipsis, ExternalLink, FolderOpen, LayoutGrid, List, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { ProjectStatusBadge, type ProjectStatus } from "@/components/domain/project-body";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { IconButton } from "@/components/ui/icon-button";
import { Skeleton } from "@/components/ui/skeleton";
import { errorCode } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { formatDate, formatDateRange } from "@/lib/format";
import { useOwnerProjects, type ProjectSummary } from "./queries";

const statuses: { value: ProjectStatus; label: string }[] = [
  { value: "draft", label: "Draft" },
  { value: "open", label: "Open" },
  { value: "ongoing", label: "Ongoing" },
  { value: "closed", label: "Closed" },
];

const pill =
  "relative inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-body-sm whitespace-nowrap after:absolute after:-inset-y-1.5 after:inset-x-0 after:content-['']";

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

function period(p: ProjectSummary) {
  return p.startDate && p.endDate ? formatDateRange(p.startDate, p.endDate) : null;
}

export function continueHref(p: ProjectSummary) {
  return `/owner/projects/${p.id}/edit?step=2`;
}

function MoreActions({ project }: { project: ProjectSummary }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <IconButton aria-label={`More actions for ${project.title}`}>
          <Ellipsis aria-hidden strokeWidth={1.75} />
        </IconButton>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="z-50 min-w-48 rounded-card border border-border bg-surface p-1 shadow-modal"
        >
          {[
            {
              label: "Edit project",
              href: `/owner/projects/${project.id}/edit?step=1`,
              icon: Pencil,
            },
            { label: "View public page", href: `/projects/${project.slug}`, icon: ExternalLink },
          ].map(({ label, href, icon: Icon }) => (
            <DropdownMenu.Item key={label} asChild>
              <Link
                href={href}
                className="flex h-11 items-center gap-3 rounded-control px-3 text-body-sm outline-none data-highlighted:bg-blue-50"
              >
                <Icon aria-hidden size={20} strokeWidth={1.75} />
                {label}
              </Link>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function ProjectsTable({ projects }: { projects: ProjectSummary[] }) {
  return (
    <div className="relative overflow-x-auto rounded-card border border-border bg-surface">
      <table className="w-full min-w-[760px] text-left text-body-sm">
        <thead className="bg-canvas text-text-muted">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">
              Project
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Status
            </th>
            <th scope="col" className="px-4 py-3 text-right font-medium">
              Needs
            </th>
            <th scope="col" className="px-4 py-3 text-right font-medium">
              Applicants
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Period
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Updated
            </th>
            <th scope="col" className="px-4 py-3">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {projects.map((p) => (
            <tr key={p.id} className="border-t border-border hover:bg-canvas">
              <td className="px-4 py-3 font-medium">
                {p.status === "draft" ? (
                  p.title
                ) : (
                  <Link href={`/projects/${p.slug}`} className="text-paper-blue hover:underline">
                    {p.title}
                  </Link>
                )}
              </td>
              <td className="px-4 py-3">
                <ProjectStatusBadge status={p.status} />
              </td>
              <td className="px-4 py-3 text-right">{p.needCount}</td>
              <td
                className={cn("px-4 py-3 text-right", p.applicantCount === 0 && "text-text-muted")}
              >
                {p.applicantCount}
              </td>
              <td className={cn("px-4 py-3", !period(p) && "text-text-muted")}>
                {period(p) ?? "Not set"}
              </td>
              <td className="px-4 py-3 text-text-muted">{formatDate(p.updatedAt)}</td>
              <td className="px-4 py-2 text-right">
                {p.status === "draft" ? (
                  <Button asChild variant="secondary" size="sm">
                    <Link href={continueHref(p)} aria-label={`Continue ${p.title}`}>
                      Continue
                    </Link>
                  </Button>
                ) : (
                  <MoreActions project={p} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ProjectCards({ projects }: { projects: ProjectSummary[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {projects.map((p) => (
        <li key={p.id}>
          <Card className="flex h-full flex-col items-start gap-3">
            <ProjectStatusBadge status={p.status} />
            <h2 className="text-h3">
              {p.status === "draft" ? (
                p.title
              ) : (
                <Link href={`/projects/${p.slug}`} className="hover:underline">
                  {p.title}
                </Link>
              )}
            </h2>
            <span className="text-body-sm text-text-muted">
              {[
                plural(p.needCount, "need", "needs"),
                p.status === "draft"
                  ? "not published"
                  : plural(p.applicantCount, "applicant", "applicants"),
                p.status === "draft" ? null : period(p),
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            {p.status === "draft" && (
              <Button asChild variant="secondary" size="sm">
                <Link href={continueHref(p)} aria-label={`Continue ${p.title}`}>
                  Continue
                </Link>
              </Button>
            )}
          </Card>
        </li>
      ))}
    </ul>
  );
}

export function MyProjects() {
  const search = useSearchParams();
  const view = search.get("view") === "cards" ? "cards" : "table";
  const status = statuses.find((s) => s.value === search.get("status"))?.value;
  const list = useOwnerProjects();
  const all = list.data?.data ?? [];
  const shown = status ? all.filter((p) => p.status === status) : all;
  const count = (s: ProjectStatus) => all.filter((p) => p.status === s).length;

  const href = (next: { view?: string; status?: string | null }) => {
    const params = new URLSearchParams();
    const v = next.view ?? view;
    const st = next.status === undefined ? status : next.status;
    if (v === "cards") params.set("view", v);
    if (st) params.set("status", st);
    const query = params.toString();
    return `/owner/projects${query ? `?${query}` : ""}`;
  };

  const summary = statuses
    .filter((s) => count(s.value) > 0)
    .map((s) => `${count(s.value)} ${s.label.toLowerCase()}`)
    .join(", ");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-h2 md:text-h1">My projects</h1>
          {list.data && (
            <span className="text-text-muted">
              {plural(all.length, "project", "projects")}
              {summary && ` · ${summary}`}
            </span>
          )}
        </div>
        <Button asChild>
          <Link href="/owner/projects/new">
            <Plus aria-hidden size={20} strokeWidth={1.75} />
            New project
          </Link>
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
          {[{ value: undefined, label: "All" }, ...statuses].map((s) => {
            const on = s.value === status;
            return (
              <Link
                key={s.label}
                href={href({ status: s.value ?? null })}
                aria-current={on ? "page" : undefined}
                className={cn(
                  pill,
                  on
                    ? "border-paper-blue bg-blue-50 text-paper-blue"
                    : "border-border bg-surface hover:bg-canvas",
                )}
              >
                {s.label}
                {!s.value && list.data && <span className="text-text-muted">{all.length}</span>}
              </Link>
            );
          })}
        </nav>
        <nav
          aria-label="View"
          className="flex rounded-control border border-border bg-surface p-0.5"
        >
          {[
            { value: "table", label: "Table", icon: List },
            { value: "cards", label: "Cards", icon: LayoutGrid },
          ].map(({ value, label, icon: Icon }) => (
            <Link
              key={value}
              href={href({ view: value })}
              aria-current={view === value ? "page" : undefined}
              className={cn(
                "flex h-10 items-center gap-1.5 rounded-control px-3 text-body-sm font-medium",
                view === value
                  ? "bg-blue-50 text-paper-blue"
                  : "text-text-muted hover:text-ink-navy",
              )}
            >
              <Icon aria-hidden size={16} strokeWidth={1.75} />
              {label}
            </Link>
          ))}
        </nav>
      </div>

      {list.isPending ? (
        <div aria-busy="true" aria-label="Loading projects" className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-14 w-full rounded-card" />
          ))}
        </div>
      ) : list.isError ? (
        <ErrorState
          title="We could not load your projects"
          description="Check your connection and try again."
          code={errorCode("PRJ", list.error)}
          action={
            <Button variant="secondary" size="sm" onClick={() => list.refetch()}>
              Try again
            </Button>
          }
        />
      ) : all.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No projects yet"
          description="Post your first project to find assistants, informants and resources."
          action={
            <Button asChild>
              <Link href="/owner/projects/new">New project</Link>
            </Button>
          }
        />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No projects with this status"
          description="Choose another status to see your other projects."
          action={
            <Button asChild variant="secondary">
              <Link href={href({ status: null })}>Show all projects</Link>
            </Button>
          }
        />
      ) : (
        <>
          {view === "table" ? (
            <ProjectsTable projects={shown} />
          ) : (
            <ProjectCards projects={shown} />
          )}
          <p className="text-body-sm text-text-muted">
            Showing 1 to {shown.length} of {shown.length}
          </p>
        </>
      )}
    </div>
  );
}
