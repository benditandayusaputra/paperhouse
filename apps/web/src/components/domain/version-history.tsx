import type { Schemas } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate, formatWeeklyHours } from "@/lib/format";

type AgreementVersion = Schemas["AgreementVersion"];
type Tone = "current" | "bad" | "past";
type HistoryItem = { key: string; title: string; caption: string; tone: Tone };

type Viewer = "owner" | "student";

export function historyItems(
  versions: AgreementVersion[],
  viewer: Viewer,
  names: { owner: string; student: string },
): HistoryItem[] {
  const items: HistoryItem[] = [];
  const by = (who: Viewer) => (viewer === who ? "by you" : `by ${names[who]}`);
  for (const v of versions) {
    const name = `Version ${v.versionNo}`;
    const hours = formatWeeklyHours(v.hoursPerWeek);
    const tone: Tone = items.length === 0 ? "current" : "past";
    if (v.status === "draft") {
      items.push({
        key: `${v.versionNo}-draft`,
        title: `${name} draft · ${hours}`,
        caption: viewer === "owner" ? "Now, by you" : "Draft, not sent",
        tone,
      });
    } else if (v.status === "sent") {
      items.push({
        key: `${v.versionNo}-sent`,
        title: `${name} · ${hours}`,
        caption: `Sent ${formatDate(v.sentAt ?? v.createdAt)} ${by("owner")}`,
        tone,
      });
    } else if (v.status === "change_requested") {
      const when = formatDate(v.changeRequestedAt ?? v.createdAt);
      items.push({
        key: `${v.versionNo}-change`,
        title: viewer === "student" ? "Change requested" : `Change requested by ${names.student}`,
        caption:
          viewer === "student"
            ? `${when} by you`
            : `${when}${v.changeNote ? ` · "${v.changeNote}"` : ""}`,
        tone: "bad",
      });
      items.push({
        key: `${v.versionNo}-sent`,
        title: `${name} · ${hours}`,
        caption: `Sent ${formatDate(v.sentAt ?? v.createdAt)}`,
        tone: "past",
      });
    } else {
      items.push({
        key: `${v.versionNo}-${v.status}`,
        title: `${name} · ${hours}`,
        caption: `Approved by both on ${formatDate(v.studentApprovedAt ?? v.createdAt)}`,
        tone: v.status === "approved" ? tone : "past",
      });
    }
  }
  return items;
}

const dotTone: Record<Tone, string> = {
  current: "border-paper-blue bg-paper-blue",
  bad: "border-returned bg-returned",
  past: "border-border bg-surface",
};

type VersionHistoryProps = {
  versions: AgreementVersion[];
  viewer: Viewer;
  names: { owner: string; student: string };
  className?: string;
};

export function VersionHistory({ versions, viewer, names, className }: VersionHistoryProps) {
  return (
    <ol className={cn("flex flex-col", className)}>
      {historyItems(versions, viewer, names).map((item, index, all) => (
        <li key={item.key} className="relative flex gap-3 pb-4 last:pb-0">
          {index < all.length - 1 && (
            <span aria-hidden className="absolute top-4 bottom-0 left-1.25 w-0.5 bg-border" />
          )}
          <span
            aria-hidden
            className={cn(
              "relative mt-1 size-3 shrink-0 rounded-full border-2",
              dotTone[item.tone],
            )}
          />
          <div className="flex flex-col">
            <span
              className={cn(
                "text-body-sm",
                item.tone === "current" ? "font-semibold text-text" : "font-medium",
                item.tone === "past" && "text-text-muted",
              )}
            >
              {item.title}
            </span>
            <span className="text-caption text-text-muted">{item.caption}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}
