import {
  BadgeCheck,
  Bell,
  Box,
  BriefcaseBusiness,
  CalendarDays,
  CircleCheck,
  GraduationCap,
  Handshake,
  Megaphone,
  MessageSquareText,
  NotebookPen,
  PiggyBank,
  QrCode,
  RefreshCw,
  ScanQrCode,
  Search,
  Share2,
  ShieldCheck,
  Signature,
  Sparkles,
  UserCheck,
  WifiOff,
} from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { PubBar } from "@/components/layout/pub-bar";
import { Sidebar } from "@/components/layout/sidebar";
import { TabBar } from "@/components/layout/tab-bar";
import { TopBar } from "@/components/layout/top-bar";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge, type BadgeStatus } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field, FieldError } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { controlClasses, Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Components", robots: { index: false } };

const brandColors = [
  { name: "Ink Navy", className: "bg-ink-navy", note: "#021B57 · headings, sidebar" },
  { name: "Paper Blue", className: "bg-paper-blue", note: "#014CD8 · actions, focus" },
  { name: "Blue 50", className: "bg-blue-50", note: "#EEF4FE · selected rows" },
  { name: "Blue 100", className: "bg-blue-100", note: "#DCE8FD · info panels" },
  { name: "Mist", className: "bg-mist", note: "#859AC9 · icons on navy" },
  { name: "Surface", className: "bg-surface", note: "#FFFFFF" },
  { name: "Canvas", className: "bg-canvas", note: "#F7F8FA" },
  { name: "Border", className: "bg-border", note: "#DADCE0" },
  { name: "Text", className: "bg-text", note: "#202124 · 16.1:1" },
  { name: "Text muted", className: "bg-text-muted", note: "#5F6368 · 6.3:1" },
];

const statusColors: { status: BadgeStatus; note: string }[] = [
  { status: "verified", note: "#1E8E3E on #E6F4EA" },
  { status: "pending", note: "#B06000 on #FEF7E0" },
  { status: "returned", note: "#C5221F on #FCE8E6" },
  { status: "draft", note: "#5F6368 on #F1F3F4" },
  { status: "ai", note: "#9334E6 on #F3E8FD · Gemini fields only" },
];

const typeScale = [
  {
    spec: "Display 40/48 semibold",
    className: "text-display text-ink-navy",
    sample: "Prove every contribution",
  },
  {
    spec: "H1 32/40 semibold",
    className: "text-h1 text-ink-navy",
    sample: "Mapping student commuting patterns",
  },
  {
    spec: "H2 24/32 semibold",
    className: "text-h2 text-ink-navy",
    sample: "Research assistant, data collection",
  },
  { spec: "H3 18/26 semibold", className: "text-h3 text-ink-navy", sample: "This week" },
  {
    spec: "Body 16/24",
    className: "text-body",
    sample: "Only verified entries appear on your public portfolio.",
  },
  {
    spec: "Body small 14/20",
    className: "text-body-sm",
    sample: "6 h/week · 8 weeks · 2 slots open",
  },
  {
    spec: "Caption 12/16 medium",
    className: "text-caption text-text-muted",
    sample: "Signed 28 Oct 2026",
  },
  {
    spec: "Mono 13/20",
    className: "font-mono text-mono text-ink-navy",
    sample: "sha256 a3f9...c21e · PH-REC-0007",
  },
];

const spacing = [
  { px: 4, className: "size-1" },
  { px: 8, className: "size-2" },
  { px: 12, className: "size-3" },
  { px: 16, className: "size-4" },
  { px: 24, className: "size-6" },
  { px: 32, className: "size-8" },
  { px: 48, className: "size-12" },
  { px: 64, className: "size-16" },
];

const icons = [
  { icon: Megaphone, label: "Post a need" },
  { icon: Search, label: "Find" },
  { icon: UserCheck, label: "Choose" },
  { icon: Handshake, label: "Agreement" },
  { icon: NotebookPen, label: "Log" },
  { icon: CircleCheck, label: "Verify" },
  { icon: Share2, label: "Share" },
  { icon: QrCode, label: "QR" },
  { icon: BadgeCheck, label: "Verified" },
  { icon: Signature, label: "Signed" },
  { icon: Sparkles, label: "AI draft" },
  { icon: ShieldCheck, label: "Consent" },
  { icon: PiggyBank, label: "Funding" },
  { icon: BriefcaseBusiness, label: "Owner" },
  { icon: GraduationCap, label: "Student" },
  { icon: ScanQrCode, label: "Verifier" },
];

const buttonRows = [
  {
    name: "Primary",
    variant: "primary",
    label: "Apply",
    hover: "bg-ink-navy",
    errorLabel: "Try again",
    error: "Could not submit",
  },
  {
    name: "Secondary",
    variant: "secondary",
    label: "Request change",
    hover: "border-paper-blue bg-blue-50",
    errorLabel: "Retry",
    error: "Not sent",
  },
  {
    name: "Tertiary",
    variant: "tertiary",
    label: "View all",
    hover: "bg-blue-50",
    errorLabel: "Reload",
    error: "Failed to load",
  },
  {
    name: "Destructive",
    variant: "destructive",
    label: "Revoke link",
    hover: "bg-returned/85",
    errorLabel: "Revoke link",
    error: "Try again",
  },
] as const;

const forcedFocus = "outline-2 outline-offset-2 outline-paper-blue";

const degreeDots = {
  Lead: "bg-ink-navy",
  Equal: "bg-paper-blue",
  Supporting: "bg-mist",
};

const creditChips: { role: string; degree: keyof typeof degreeDots; showDegree: boolean }[] = [
  { role: "Investigation", degree: "Lead", showDegree: true },
  { role: "Data curation", degree: "Equal", showDegree: true },
  { role: "Visualization", degree: "Supporting", showDegree: true },
  { role: "Conceptualization", degree: "Supporting", showDegree: false },
  { role: "Formal analysis", degree: "Supporting", showDegree: false },
  { role: "Methodology", degree: "Supporting", showDegree: false },
  { role: "Software", degree: "Supporting", showDegree: false },
  { role: "Writing: original draft", degree: "Supporting", showDegree: false },
];

const motivation =
  "I have run two campus surveys with Google Forms and cleaned the data in Python. I commute from Depok every day.";

const people = {
  student: { initials: "NP", name: "Nadia Putri", sub: "nadia.putri@student.demo.ac.id" },
  owner: { initials: "RK", name: "Dr. Rina Kartika", sub: "rina.kartika@demo.ac.id" },
  admin: { initials: "YH", name: "Yusuf Hakim", sub: "Admin, Faculty of Computing" },
};

function Section({
  number,
  title,
  note,
  children,
}: {
  number: string;
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-6" aria-labelledby={`section-${number}`}>
      <div className="flex flex-col gap-1">
        <span className="text-overline text-text-muted">{number}</span>
        <h2 id={`section-${number}`} className="text-h2">
          {title}
        </h2>
        {note && <p className="text-body-sm text-text-muted">{note}</p>}
      </div>
      {children}
    </section>
  );
}

function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("font-mono text-mono text-text-muted", className)}>{children}</span>;
}

export default function ComponentsCatalog() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-16 bg-surface px-4 py-16 lg:px-20">
      <header className="dotgrid flex flex-wrap items-center justify-between gap-8 rounded-sheet border border-border p-12">
        <div className="flex flex-col gap-4">
          <span className="text-h1 text-ink-navy">PaperHouse</span>
          <h1 className="text-display">Design system v1</h1>
          <p className="max-w-160 text-text-muted">
            Find research roles and prove every contribution. Tokens, type and components for every
            screen, desktop and mobile. Use only these tokens.
          </p>
        </div>
      </header>

      <Section
        number="01"
        title="Color"
        note="One accent per screen: Paper Blue. Status colors only on badges, seals and alerts."
      >
        <div className="grid grid-cols-2 gap-6 md:grid-cols-5">
          {brandColors.map(({ name, className, note }) => (
            <div key={name} className="flex flex-col gap-2">
              <div className={cn("h-20 rounded-card border border-border", className)} />
              <span className="text-body-sm font-semibold">{name}</span>
              <Mono>{note}</Mono>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-6">
          {statusColors.map(({ status, note }) => (
            <Card
              key={status}
              variant="flat"
              padding="sm"
              className="flex flex-col items-start gap-2"
            >
              <Badge status={status} />
              <Mono>{note}</Mono>
            </Card>
          ))}
          <Card variant="flat" padding="sm" className="flex flex-col items-start gap-2">
            <Chip variant="simulation">Simulation</Chip>
            <Mono>amber dashed border + label</Mono>
          </Card>
        </div>
      </Section>

      <Section
        number="02"
        title="Typography"
        note="Google Sans, fallback Inter. Google Sans Code for hashes and IDs. Sentence case everywhere."
      >
        <Card variant="flat" className="flex flex-col gap-4 p-8">
          {typeScale.map(({ spec, className, sample }) => (
            <div key={spec} className="flex flex-col gap-1 md:flex-row md:items-center md:gap-8">
              <Mono className="w-50 shrink-0">{spec}</Mono>
              <span className={className}>{sample}</span>
            </div>
          ))}
          <div className="flex flex-col gap-1 md:flex-row md:items-center md:gap-8">
            <Mono className="w-50 shrink-0">Overline 12/16 medium</Mono>
            <span className="text-overline text-text-muted">01</span>
          </div>
        </Card>
      </Section>

      <div className="grid items-start gap-12 md:grid-cols-3">
        <Section number="03" title="Spacing and radius">
          <div className="flex flex-wrap items-end gap-3">
            {spacing.map(({ px, className }) => (
              <div key={px} className="flex flex-col items-center gap-1">
                <div className={cn("bg-paper-blue", className)} />
                <span className="text-caption text-text-muted">{px}</span>
              </div>
            ))}
          </div>
          <div className="flex gap-3">
            <div className="h-12 w-16 rounded-control border-[1.5px] border-ink-navy" />
            <div className="h-12 w-16 rounded-card border-[1.5px] border-ink-navy" />
            <div className="h-12 w-16 rounded-sheet border-[1.5px] border-ink-navy" />
            <div className="h-8 w-16 rounded-full border-[1.5px] border-ink-navy" />
          </div>
          <span className="text-body-sm text-text-muted">
            8 inputs, buttons · 12 cards · 16 sheets, modals · full chips
          </span>
        </Section>
        <Section number="04" title="Elevation">
          <div className="flex gap-6">
            <Card padding="sm" className="h-24 w-40">
              <span className="text-body-sm font-medium">Card</span>
            </Card>
            <div className="h-24 w-40 rounded-sheet bg-surface p-4 shadow-modal">
              <span className="text-body-sm font-medium">Modal</span>
            </div>
          </div>
          <span className="text-body-sm text-text-muted">
            Two levels only, tinted Ink Navy at 6 to 14% opacity.
          </span>
        </Section>
        <Section number="05" title="Grid">
          <div className="grid h-16 grid-cols-12 gap-1.5">
            {Array.from({ length: 12 }, (_, column) => (
              <div key={column} className="bg-blue-50" />
            ))}
          </div>
          <span className="text-body-sm text-text-muted">
            Desktop: 12 columns, 1200 px max content, 24 px gutters, 248 px sidebar. Mobile: 4
            columns, 16 px margins, 390 px frame. Touch targets 44 px minimum.
          </span>
        </Section>
      </div>

      <Section
        number="06"
        title="Icons"
        note="Lucide, 1.75 stroke. 20 px in UI, 16 px in chips. Always paired with text, or given an aria-label."
      >
        <div className="grid grid-cols-4 gap-3 md:grid-cols-8">
          {icons.map(({ icon: Icon, label }) => (
            <Card
              key={label}
              variant="flat"
              padding="sm"
              className="flex flex-col items-center gap-2"
            >
              <Icon aria-hidden size={24} strokeWidth={1.75} className="text-ink-navy" />
              <span className="text-caption">{label}</span>
            </Card>
          ))}
        </div>
      </Section>

      <Section
        number="07"
        title="Buttons"
        note="Height 40 desktop, 48 mobile. Focus ring 2 px Paper Blue with 2 px white offset."
      >
        <Card variant="flat" className="overflow-x-auto">
          <div className="grid min-w-240 grid-cols-[140px_repeat(6,minmax(0,1fr))] items-center justify-items-start gap-x-3 gap-y-4">
            <span />
            {["Default", "Hover", "Focus", "Disabled", "Error", "Loading"].map((state) => (
              <span key={state} className="text-caption text-text-muted">
                {state}
              </span>
            ))}
            {buttonRows.map((row) => (
              <ButtonRow key={row.name} {...row} />
            ))}
          </div>
        </Card>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg">
            <Megaphone aria-hidden size={20} strokeWidth={1.75} />
            Post a need
          </Button>
          <Button variant="secondary">
            <Share2 aria-hidden size={20} strokeWidth={1.75} />
            Share
          </Button>
          <Button size="sm">Verify</Button>
          <IconButton aria-label="Notifications, 3 unread" count={3}>
            <Bell aria-hidden strokeWidth={1.75} />
          </IconButton>
          <span className="text-body-sm text-text-muted">
            Large (mobile 48), with icon, small 32, icon button 40
          </span>
        </div>
      </Section>

      <Section
        number="08"
        title="Inputs"
        note="Every input has a visible label. Errors are written in text with an icon, never color alone."
      >
        <Card variant="flat" className="grid gap-4 md:grid-cols-6">
          <Field label="Default">
            <Input placeholder="Full name" />
          </Field>
          <Field label="Hover">
            <Input defaultValue="Nadia Putri" className="border-text-muted" />
          </Field>
          <Field label="Focus">
            <Input defaultValue="Nadia Putri" className={cn("border-paper-blue", forcedFocus)} />
          </Field>
          <Field label="Disabled">
            <Input disabled defaultValue="nadia.putri@student.demo.ac.id" />
          </Field>
          <Field label="Error" error="Enter between 1 and 40 hours">
            <Input type="number" defaultValue="0" />
          </Field>
          <div className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium">Loading</span>
            <Skeleton className="h-10" />
            <p className="text-body-sm text-text-muted">Loading your profile</p>
          </div>
        </Card>
        <Card variant="flat" className="grid gap-6 md:grid-cols-3">
          <Field
            label="Motivation"
            hint="Tell the owner why this role fits you."
            counter={`${motivation.length} / 500`}
          >
            <Textarea defaultValue={motivation} maxLength={500} />
          </Field>
          <div className="flex flex-col gap-4">
            <Field label="Program">
              <select
                className={cn(controlClasses, "h-12 md:h-10")}
                defaultValue="Information Systems"
              >
                <option>Information Systems</option>
                <option>Computer Science</option>
              </select>
            </Field>
            <div className="relative">
              <Field label="Date">
                <Input defaultValue="12 Sep 2026" className="pr-10" />
              </Field>
              <CalendarDays
                aria-hidden
                size={20}
                strokeWidth={1.75}
                className="pointer-events-none absolute right-3 bottom-3.5 text-text-muted md:bottom-2.5"
              />
            </div>
          </div>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-3 text-body-sm font-medium">Checkbox and radio</legend>
            <label className="flex min-h-11 items-center gap-3 text-body-sm">
              <input type="checkbox" defaultChecked className="size-5 accent-paper-blue" />
              Share my profile with the project owner
            </label>
            <label className="flex min-h-11 items-center gap-3 text-body-sm">
              <input type="checkbox" className="size-5 accent-paper-blue" />I am available on
              weekends
            </label>
            <label className="flex min-h-11 items-center gap-3 text-body-sm">
              <input
                type="radio"
                name="work-mode"
                defaultChecked
                className="size-5 accent-paper-blue"
              />
              Onsite
            </label>
            <label className="flex min-h-11 items-center gap-3 text-body-sm">
              <input type="radio" name="work-mode" className="size-5 accent-paper-blue" />
              Remote
            </label>
          </fieldset>
        </Card>
      </Section>

      <Section
        number="09"
        title="Badges and chips"
        note="Every status badge has an icon and text. Hover a CRediT chip for its definition."
      >
        <Card variant="flat" className="flex flex-col gap-6">
          <div className="flex flex-wrap gap-2">
            {(
              [
                "verified",
                "pending",
                "returned",
                "draft",
                "active",
                "ended",
                "notValid",
                "revoked",
                "ai",
                "finalDay",
              ] as const
            ).map((status) => (
              <Badge key={status} status={status} />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Chip icon={UserCheck}>Assistant</Chip>
            <Chip icon={MessageSquareText}>Informant</Chip>
            <Chip icon={PiggyBank}>Funds</Chip>
            <Chip icon={Box}>Resources</Chip>
            <span className="text-body-sm text-text-muted">Need type chips</span>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-body-sm">
            {Object.entries(degreeDots).map(([degree, dot]) => (
              <span key={degree} className="flex items-center gap-2">
                <span aria-hidden className={cn("size-2.5 rounded-full", dot)} />
                {degree}
              </span>
            ))}
            <span className="text-text-muted">CRediT degree marker</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {creditChips.map(({ role, degree, showDegree }) => (
              <Chip key={role}>
                <span aria-hidden className={cn("size-2.5 rounded-full", degreeDots[degree])} />
                {role}
                {showDegree && <span className="text-caption text-text-muted">{degree}</span>}
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Chip>Filter</Chip>
            <Chip variant="selected">Remote</Chip>
            <Chip variant="match">92% skill match</Chip>
            <Chip variant="simulation">Simulation: no real money moves</Chip>
          </div>
        </Card>
      </Section>

      <Section
        number="13"
        title="Feedback"
        note="Alerts, empty, error and loading states, avatars and cards."
      >
        <div className="grid items-start gap-6 md:grid-cols-3">
          <div className="flex flex-col gap-3">
            <Alert tone="info">Edits after verification create a new version.</Alert>
            <Alert tone="success">Signature matches.</Alert>
            <Alert tone="warning">Log due Friday, 31 Oct 2026.</Alert>
            <Alert tone="error">We could not load the queue. Check your connection.</Alert>
          </div>
          <EmptyState
            title="All caught up"
            description="New log entries will appear here."
            action={<Button variant="secondary">View verified logs</Button>}
          />
          <Card variant="flat" className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="flex grow flex-col gap-2">
                <Skeleton className="w-[70%]" />
                <Skeleton className="w-[40%]" />
              </div>
            </div>
            <Skeleton />
            <Skeleton className="w-[85%]" />
            <span className="text-caption text-text-muted">
              Skeleton loader, respects reduced motion
            </span>
          </Card>
        </div>
        <div className="grid items-start gap-6 md:grid-cols-3">
          <ErrorState
            title="We could not load needs"
            description="Check your connection and try again. Your filters are kept."
            code="EXP-503"
            occurredAt="26 Nov 2026, 14:10 WIB"
            icon={WifiOff}
            action={
              <Button variant="secondary" size="sm">
                <RefreshCw aria-hidden size={16} strokeWidth={1.75} />
                Try again
              </Button>
            }
          />
          <Card variant="flat" className="flex items-center gap-2">
            <Avatar initials="RK" size="sm" />
            <Avatar initials="NP" />
            <Avatar initials="NP" size="lg" />
            <span className="text-body-sm text-text-muted">Avatars with initials</span>
          </Card>
          <div className="flex flex-col gap-3">
            <Card>
              <h3 className="text-h3">Raised card</h3>
              <p className="text-body-sm text-text-muted">Shadow card, 12 px radius.</p>
            </Card>
            <Card variant="flat">
              <h3 className="text-h3">Flat card</h3>
              <p className="text-body-sm text-text-muted">Border only.</p>
            </Card>
          </div>
        </div>
      </Section>

      <Section
        number="Layout"
        title="Navigation shells"
        note="Sidebar, top bar, mobile tab bar, public bar and app shell."
      >
        <div className="grid gap-6 md:grid-cols-3">
          {(["student", "owner", "admin"] as const).map((role) => (
            <div key={role} className="flex flex-col gap-2">
              <span className="text-caption text-text-muted">Sidebar, {role}</span>
              <div className="h-180 w-fit overflow-hidden rounded-card border border-border">
                <Sidebar
                  role={role}
                  active={role === "admin" ? "domains" : "home"}
                  person={people[role]}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-caption text-text-muted">
            Top bar, student and owner (mobile bar below 1024 px)
          </span>
          <div className="overflow-hidden rounded-card border border-border">
            <TopBar role="student" title="Home" unreadCount={3} />
          </div>
          <div className="overflow-hidden rounded-card border border-border">
            <TopBar role="owner" title="Home" unreadCount={3} />
          </div>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {(["student", "owner", "admin"] as const).map((role) => (
            <div key={role} className="flex flex-col gap-2">
              <span className="text-caption text-text-muted">Tab bar, {role}</span>
              <div className="max-w-97.5 overflow-hidden rounded-card border border-border">
                <TabBar role={role} active={role === "admin" ? "overview" : "home"} />
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-caption text-text-muted">Public bar, with and without sign in</span>
          <div className="overflow-hidden rounded-card border border-border">
            <PubBar />
          </div>
          <div className="overflow-hidden rounded-card border border-border">
            <PubBar showSignIn={false} />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-caption text-text-muted">App shell, owner on verify logs</span>
          <div
            inert
            className="h-160 transform-gpu overflow-hidden rounded-card border border-border"
          >
            <AppShell
              role="owner"
              active="verify"
              title="Verify logs"
              person={people.owner}
              unreadCount={3}
            >
              <EmptyState title="All caught up" description="New log entries will appear here." />
            </AppShell>
          </div>
        </div>
      </Section>
    </main>
  );
}

function ButtonRow({
  name,
  variant,
  label,
  hover,
  errorLabel,
  error,
}: (typeof buttonRows)[number]) {
  return (
    <>
      <span className="text-body-sm font-medium">{name}</span>
      <Button variant={variant}>{label}</Button>
      <Button variant={variant} className={hover}>
        {label}
      </Button>
      <Button variant={variant} className={forcedFocus}>
        {label}
      </Button>
      <Button variant={variant} disabled>
        {label}
      </Button>
      <div className="flex flex-col items-start gap-1">
        <Button variant={variant}>{errorLabel}</Button>
        <FieldError>{error}</FieldError>
      </div>
      <Button variant={variant} loading>
        {label}
      </Button>
    </>
  );
}
