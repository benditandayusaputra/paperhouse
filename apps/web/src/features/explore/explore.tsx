"use client";

import { ChevronDown, FileSearch, Megaphone, Search, Send, WifiOff } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { useState } from "react";
import { NeedCard, needTypes } from "@/components/domain/need-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/features/me/queries";
import { ApplicationStatusBadge } from "@/features/applications/status";
import { errorCode } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { formatDate, formatTime } from "@/lib/format";
import {
  clearedFilters,
  filtersToSearch,
  hasFilters,
  pageSize,
  parseFilters,
  type ExploreFilters,
} from "./filters";
import { useExplore, type NeedCardData } from "./queries";

const pill =
  "relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-body-sm whitespace-nowrap after:absolute after:-inset-y-1.5 after:inset-x-0 after:content-['']";
const pillOff = "border-border bg-surface text-text hover:bg-canvas";
const pillOn = "border-paper-blue bg-blue-50 text-paper-blue";

type Option<T> = { value: T | undefined; label: string };

function FilterMenu<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | undefined;
  options: Option<T>[];
  onChange: (value: T | undefined) => void;
}) {
  const current = options.find((o) => o.value === value) ?? options[0];
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={`${label}: ${current.label}`}
        className={cn(pill, value === undefined ? pillOff : pillOn)}
      >
        {current.label}
        <ChevronDown aria-hidden size={16} strokeWidth={1.75} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={4}
          className="z-50 min-w-48 rounded-card border border-border bg-surface p-1 shadow-modal"
        >
          <DropdownMenu.RadioGroup
            value={String(value ?? "")}
            onValueChange={(next) =>
              onChange(options.find((o) => String(o.value ?? "") === next)?.value)
            }
          >
            {options.map((o) => (
              <DropdownMenu.RadioItem
                key={String(o.value ?? "")}
                value={String(o.value ?? "")}
                className="flex h-11 cursor-pointer items-center rounded-control px-3 text-body-sm outline-none data-highlighted:bg-blue-50 data-[state=checked]:font-semibold data-[state=checked]:text-paper-blue"
              >
                {o.label}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

function CardActions({ card }: { card: NeedCardData }) {
  const details = `/student/projects/${card.project.slug}`;
  const mine = card.myApplication;
  if (mine?.status && mine.status !== "withdrawn") {
    return (
      <>
        <ApplicationStatusBadge status={mine.status}>
          {mine.status === "submitted" && mine.submittedAt
            ? `Applied ${formatDate(mine.submittedAt)}`
            : undefined}
        </ApplicationStatusBadge>
        <Button asChild variant="secondary" size="sm">
          <Link href="/student/applications">View application</Link>
        </Button>
      </>
    );
  }
  return (
    <>
      <Button asChild variant="secondary" size="sm">
        <Link href={details} aria-label={`Details: ${card.need.title}`}>
          Details
        </Link>
      </Button>
      {card.need.type === "assistant" && (
        <Button asChild size="sm">
          <Link href={`${details}?apply=${card.need.id}`} aria-label={`Apply: ${card.need.title}`}>
            <Send aria-hidden size={16} strokeWidth={1.75} />
            Apply
          </Link>
        </Button>
      )}
    </>
  );
}

function LoadingCards() {
  return (
    <div aria-busy="true" aria-label="Loading needs" className="flex flex-col gap-4">
      {[55, 45, 50].map((w) => (
        <div key={w} className="flex flex-col gap-3 rounded-card bg-surface p-6 shadow-card">
          <Skeleton className="h-6 w-30 rounded-full" />
          <Skeleton className="h-5" style={{ width: `${w}%` }} />
          <Skeleton className="w-2/5" />
          <div className="flex gap-2">
            <Skeleton className="h-7 w-28 rounded-full" />
            <Skeleton className="h-7 w-28 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Pager({
  page,
  total,
  href,
}: {
  page: number;
  total: number;
  href: (page: number) => string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-body-sm text-text-muted">
      <span>
        Showing {from} to {to} of {total}
      </span>
      <nav aria-label="Pages" className="flex gap-1">
        {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
          <Link
            key={n}
            href={href(n)}
            aria-current={n === page ? "page" : undefined}
            aria-label={`Page ${n}`}
            className={cn(
              "flex size-11 items-center justify-center rounded-control md:size-10",
              n === page ? "bg-blue-50 font-semibold text-paper-blue" : "text-text hover:bg-canvas",
            )}
          >
            {n}
          </Link>
        ))}
      </nav>
    </div>
  );
}

function SearchBox({ value, onSearch }: { value: string; onSearch: (q: string) => void }) {
  const [text, setText] = useState(value);
  const [synced, setSynced] = useState(value);
  if (synced !== value) {
    setSynced(value);
    setText(value);
  }
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(text.trim());
      }}
      className="relative"
    >
      <Search
        aria-hidden
        size={20}
        strokeWidth={1.75}
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-muted"
      />
      <label htmlFor="explore-search" className="sr-only">
        Search needs
      </label>
      <Input
        id="explore-search"
        type="search"
        maxLength={80}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Search by project, role or skill"
        className="h-12 pl-10 md:h-12"
      />
    </form>
  );
}

export function Explore() {
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const filters = parseFilters(new URLSearchParams(search.toString()));
  const me = useMe().data;
  const result = useExplore(filters);

  const hrefFor = (next: Partial<ExploreFilters>) => {
    const query = filtersToSearch({ ...filters, page: 1, ...next });
    return `${pathname}${query ? `?${query}` : ""}`;
  };
  const go = (next: Partial<ExploreFilters>) => router.replace(hrefFor(next), { scroll: false });
  const onSearch = (q: string) => {
    if (q !== filters.q) go({ q });
  };

  const toggleType = (type: ExploreFilters["types"][number]) =>
    go({
      types: filters.types.includes(type)
        ? filters.types.filter((t) => t !== type)
        : [...filters.types, type],
    });

  const cards = result.data?.data ?? [];
  const total = result.data?.meta.total ?? 0;
  const projectCount = result.data?.meta.projectCount ?? 0;
  const clearAll = () => router.replace(hrefFor(clearedFilters(filters.sort)), { scroll: false });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 md:text-h1">Explore needs</h1>
        <p className="text-text-muted">
          Research roles across the {me?.faculty ?? "Faculty of Computing"} pilot. Sorted by skill
          match.
        </p>
      </div>

      <SearchBox value={filters.q} onSearch={onSearch} />

      <div role="group" aria-label="Filters" className="flex flex-wrap items-center gap-2">
        {needTypes.map(({ type, label, icon: Icon }) => {
          const on = filters.types.includes(type);
          return (
            <button
              key={type}
              type="button"
              aria-pressed={on}
              onClick={() => toggleType(type)}
              className={cn(pill, on ? pillOn : pillOff)}
            >
              <Icon aria-hidden size={16} strokeWidth={1.75} />
              {label}
            </button>
          );
        })}
        <span aria-hidden className="mx-1 hidden h-6 w-px bg-border md:block" />
        <FilterMenu
          label="Skill"
          value={filters.skill || undefined}
          options={[
            { value: undefined, label: "Skill: any" },
            ...(me?.skills ?? []).map((s) => ({ value: s, label: `Skill: ${s}` })),
          ]}
          onChange={(skill) => go({ skill: skill ?? "" })}
        />
        <FilterMenu
          label="Hours per week"
          value={filters.maxHours}
          options={[
            { value: undefined, label: "Any hours" },
            ...[4, 6, 8, 12].map((h) => ({ value: h, label: `Up to ${h} h/week` })),
          ]}
          onChange={(maxHours) => go({ maxHours })}
        />
        <FilterMenu
          label="Duration"
          value={filters.maxWeeks}
          options={[
            { value: undefined, label: "Duration" },
            ...[4, 8, 12, 16].map((w) => ({ value: w, label: `Up to ${w} weeks` })),
          ]}
          onChange={(maxWeeks) => go({ maxWeeks })}
        />
        <FilterMenu
          label="Faculty"
          value={filters.faculty || undefined}
          options={[
            { value: undefined, label: "Any faculty" },
            ...(me?.faculty ? [{ value: me.faculty, label: me.faculty }] : []),
            ...(filters.faculty && filters.faculty !== me?.faculty
              ? [{ value: filters.faculty, label: filters.faculty }]
              : []),
          ]}
          onChange={(faculty) => go({ faculty: faculty ?? "" })}
        />
        <FilterMenu
          label="Work mode"
          value={filters.workMode}
          options={[
            { value: undefined, label: "Onsite or remote" },
            { value: "onsite" as const, label: "Onsite" },
            { value: "remote" as const, label: "Remote" },
          ]}
          onChange={(workMode) => go({ workMode })}
        />
        <Button variant="tertiary" size="sm" onClick={clearAll} disabled={!hasFilters(filters)}>
          Clear all
        </Button>
      </div>

      {result.isPending ? (
        <LoadingCards />
      ) : result.isError ? (
        <ErrorState
          icon={WifiOff}
          title="We could not load needs"
          description="Check your connection and try again. Your filters are kept."
          code={errorCode("EXP", result.error)}
          occurredAt={`${formatDate(new Date(result.errorUpdatedAt))}, ${formatTime(new Date(result.errorUpdatedAt))}`}
          action={
            <Button variant="secondary" size="sm" onClick={() => result.refetch()}>
              Try again
            </Button>
          }
        />
      ) : total === 0 && hasFilters(filters) ? (
        <EmptyState
          icon={FileSearch}
          title={filters.q ? `No needs match "${filters.q}"` : "No needs match these filters"}
          description="Try fewer filters or a broader skill. Owners post new needs every week during the pilot."
          action={<Button onClick={clearAll}>Clear filters</Button>}
        />
      ) : total === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="No open needs yet"
          description="The pilot starts with five projects in the Faculty of Computing. We will notify you when the first need is posted."
        />
      ) : (
        <section aria-label="Results" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-body-sm text-text-muted" aria-live="polite">
              {plural(total, "need", "needs")} · {plural(projectCount, "project", "projects")}
            </p>
            <FilterMenu
              label="Sort"
              value={filters.sort === "newest" ? "newest" : undefined}
              options={[
                { value: undefined, label: "Sort: Best match" },
                { value: "newest" as const, label: "Sort: Newest" },
              ]}
              onChange={(sort) => go({ sort: sort ?? "match" })}
            />
          </div>
          {cards.map((card) => (
            <NeedCard
              key={card.need.id}
              need={card.need}
              project={card.project}
              owner={card.owner}
              matchPercent={card.matchPercent}
              href={`/student/projects/${card.project.slug}`}
              actions={<CardActions card={card} />}
            />
          ))}
          <Pager
            page={filters.page}
            total={total}
            href={(page) => {
              const query = filtersToSearch({ ...filters, page });
              return `${pathname}${query ? `?${query}` : ""}`;
            }}
          />
        </section>
      )}
    </div>
  );
}
