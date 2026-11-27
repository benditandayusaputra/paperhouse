import {
  BadgeCheck,
  Box,
  ChevronRight,
  CircleCheck,
  MessageSquareText,
  PiggyBank,
  RefreshCw,
  UserCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import type { Schemas } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate, formatDateRange, formatRupiah } from "@/lib/format";
import {
  CreditRoleChip,
  NeedTypeChip,
  needAvailability,
  needMeta,
  type NeedType,
} from "./need-card";

export type PublicProject = Schemas["PublicProject"];
export type PublicNeed = PublicProject["needs"][number];
export type ProjectStatus = Schemas["ProjectStatus"];
export type ProjectBodyMode = "public" | "student" | "applied";

export function ProjectStatusBadge({
  status,
  className,
}: {
  status: ProjectStatus;
  className?: string;
}) {
  if (status === "open")
    return (
      <Badge status="verified" icon={CircleCheck} className={className}>
        Open
      </Badge>
    );
  if (status === "ongoing")
    return (
      <Badge status="active" icon={RefreshCw} className={className}>
        Ongoing
      </Badge>
    );
  if (status === "closed")
    return (
      <Badge status="ended" className={className}>
        Closed
      </Badge>
    );
  return <Badge status="draft" className={className} />;
}

function lowerFirst(text: string) {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function SignInToApply({ slug }: { slug: string }) {
  return (
    <Button asChild>
      <Link href={`/signin?returnTo=${encodeURIComponent(`/student/projects/${slug}`)}`}>
        Sign in to apply
      </Link>
    </Button>
  );
}

function AssistantNeed({ need, action }: { need: PublicNeed; action: ReactNode }) {
  const meta = [needMeta(need), need.applyBy ? `Apply by ${formatDate(need.applyBy)}` : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="text-h3">{need.title}</h3>
          <span className="text-body-sm text-text-muted">{meta}</span>
        </div>
        {need.slots !== undefined && (
          <Badge status="active" icon={Users}>
            {need.slots - need.filledSlots} of {need.slots} slots open
          </Badge>
        )}
      </div>
      {need.description && <p className="text-body-sm text-text-muted">{need.description}</p>}
      {need.creditRoles && need.creditRoles.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-caption text-text-muted">CRediT roles offered</span>
          <div className="flex flex-wrap gap-2">
            {need.creditRoles.map((role) => (
              <CreditRoleChip key={role} role={role} />
            ))}
          </div>
        </div>
      )}
      {need.skills && need.skills.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-caption text-text-muted">Skills</span>
          <ul className="flex flex-wrap gap-2">
            {need.skills.map((skill) => (
              <li key={skill}>
                <Chip className="bg-canvas">{skill}</Chip>
              </li>
            ))}
          </ul>
        </div>
      )}
      <hr className="border-border" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-body-sm text-text-muted">
          {need.recognition?.text ? `Recognition: ${lowerFirst(need.recognition.text)}` : ""}
        </span>
        {action}
      </div>
    </Card>
  );
}

function OtherNeed({ need, action }: { need: PublicNeed; action: ReactNode }) {
  const availability = needAvailability(need);
  const isFunds = need.type === "funds";
  return (
    <Card
      variant="flat"
      className={cn(
        "flex flex-col gap-3",
        isFunds && "border-dashed border-pending bg-pending-bg/40",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="text-h3">{need.title}</h3>
          <span className="text-body-sm text-text-muted">{needMeta(need)}</span>
        </div>
        {availability && (
          <Badge status="active" icon={Users}>
            {availability}
          </Badge>
        )}
      </div>
      {need.description && <p className="text-body-sm text-text-muted">{need.description}</p>}
      {need.type === "informant" && (
        <p className="text-body-sm text-text-muted">
          You will see time, place and contact only after you read and accept the consent page.
        </p>
      )}
      {action}
    </Card>
  );
}

const sectionOrder: NeedType[] = ["assistant", "informant", "funds", "resources"];

function NeedSection({
  type,
  needs,
  needAction,
}: {
  type: NeedType;
  needs: PublicNeed[];
  needAction: (need: PublicNeed) => ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3" aria-label={`${type} needs`}>
      <div className="flex flex-wrap items-center gap-2">
        <NeedTypeChip type={type} />
        {type === "assistant" && (
          <span className="text-body-sm text-text-muted">
            {needs.length} {needs.length === 1 ? "role" : "roles"}
          </span>
        )}
        {type === "funds" && <Chip variant="simulation">Simulation: no real money moves</Chip>}
      </div>
      {needs.map((need) =>
        type === "assistant" ? (
          <AssistantNeed key={need.id} need={need} action={needAction(need)} />
        ) : (
          <OtherNeed key={need.id} need={need} action={needAction(need)} />
        ),
      )}
    </section>
  );
}

function SummaryRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof UserCheck;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-2">
        <Icon aria-hidden size={20} strokeWidth={1.75} className="text-paper-blue" />
        {label}
      </span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}

function NeedsSummary({ project }: { project: PublicProject }) {
  const has = (type: NeedType) => project.needs.some((need) => need.type === type);
  const { summary } = project;
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-h3">What this project needs</h2>
      <div className="flex flex-col gap-3 text-body-sm">
        {has("assistant") && (
          <SummaryRow
            icon={UserCheck}
            label="Assistants"
            value={`${summary.assistantSlots} ${summary.assistantSlots === 1 ? "slot" : "slots"}`}
          />
        )}
        {has("informant") && (
          <SummaryRow
            icon={MessageSquareText}
            label="Informants"
            value={`${summary.informantsOpen} of ${summary.informantsTarget}`}
          />
        )}
        {has("funds") && summary.fundsRemaining !== undefined && (
          <SummaryRow
            icon={PiggyBank}
            label="Funds"
            value={`${formatRupiah(summary.fundsRemaining)} left`}
          />
        )}
        {has("resources") && (
          <SummaryRow
            icon={Box}
            label="Resources"
            value={`${summary.resourcesOffered} of ${summary.resourcesNeeded}`}
          />
        )}
      </div>
      <hr className="border-border" />
      <dl className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-3 gap-y-2 text-body-sm">
        {project.startDate && project.endDate && (
          <>
            <dt className="text-text-muted">Period</dt>
            <dd>{formatDateRange(project.startDate, project.endDate)}</dd>
          </>
        )}
        {project.program && (
          <>
            <dt className="text-text-muted">Program</dt>
            <dd>{project.program}</dd>
          </>
        )}
        <dt className="text-text-muted">Data</dt>
        <dd>Synthetic, pilot only</dd>
      </dl>
    </Card>
  );
}

type ProjectBodyProps = {
  project: PublicProject;
  mode?: ProjectBodyMode;
  headerActions?: ReactNode;
  needAction?: (need: PublicNeed) => ReactNode;
};

export function ProjectBody({
  project,
  mode = "public",
  headerActions,
  needAction,
}: ProjectBodyProps) {
  const action =
    needAction ??
    ((need: PublicNeed) =>
      need.type === "assistant" ? <SignInToApply slug={project.slug} /> : null);
  const place = [project.faculty, project.campus].filter(Boolean).join(" · ");
  const ownerLine = [project.owner.title, "Project owner"].filter(Boolean).join(" · ");
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        {mode !== "public" && (
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-2 text-body-sm text-text-muted"
          >
            <Link href="/student/explore" className="text-paper-blue hover:underline">
              Explore needs
            </Link>
            <ChevronRight aria-hidden size={16} strokeWidth={1.75} />
            <span>Project</span>
          </nav>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <ProjectStatusBadge status={project.status} />
          {place && <span className="text-body-sm text-text-muted">{place}</span>}
        </div>
        <h1 className="max-w-[820px] text-h2 break-words md:text-h1">{project.title}</h1>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Avatar initials={project.owner.initials} />
            <div className="flex flex-col">
              <span className="text-body-sm font-semibold">{project.owner.name}</span>
              <span className="text-caption text-text-muted">{ownerLine}</span>
            </div>
          </div>
          {headerActions && <div className="flex gap-2">{headerActions}</div>}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          {project.abstract && (
            <Card variant="flat" className="flex flex-col gap-3">
              <h2 className="text-h3">Abstract</h2>
              <p className="whitespace-pre-line text-text-muted">{project.abstract}</p>
            </Card>
          )}
          {sectionOrder.map((type) => {
            const needs = project.needs.filter((need) => need.type === type);
            return needs.length > 0 ? (
              <NeedSection key={type} type={type} needs={needs} needAction={action} />
            ) : null;
          })}
        </div>
        <aside className="flex flex-col gap-4">
          <NeedsSummary project={project} />
          <div className="flex flex-col gap-2 rounded-card border border-blue-100 bg-blue-50 p-4">
            <span className="flex items-center gap-2 text-body-sm font-semibold text-ink-navy">
              <BadgeCheck aria-hidden size={20} strokeWidth={1.75} className="text-paper-blue" />
              Contributions here are verifiable
            </span>
            <span className="text-body-sm text-ink-navy">
              Accepted students agree on CRediT roles. Each verified week is signed and can appear
              on their public portfolio.
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}
