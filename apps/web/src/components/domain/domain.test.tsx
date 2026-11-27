import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import type { Schemas } from "@/lib/api/types";
import { ChangeDiffTable, groupDiffs } from "./change-diff-table";
import { RecordCard } from "./record-card";
import { historyItems } from "./version-history";
import { SealBlock, VerificationSeal } from "./verification-seal";

afterEach(cleanup);

function entry(
  overrides: Partial<Schemas["Entry"]> = {},
  current: Partial<Schemas["EntryVersion"]> = {},
) {
  const version: Schemas["EntryVersion"] = {
    versionNo: 1,
    status: "verified",
    workDate: "2026-10-08",
    minutes: 360,
    role: "visualization",
    description: "Drew route maps for 3 commuting corridors",
    verifiedAt: "2026-10-14T02:10:00Z",
    createdAt: "2026-10-08T08:00:00Z",
    ...current,
  };
  return {
    id: "e6",
    code: "PH-REC-0006",
    agreementId: "a1",
    weekNo: 6,
    weekStart: "2026-10-06",
    weekEnd: "2026-10-12",
    dueDate: "2026-10-09",
    status: version.status,
    current: version,
    ...overrides,
  } satisfies Schemas["Entry"];
}

describe("RecordCard", () => {
  test("F5.8 shows the week, range, title, hours and status badge", () => {
    render(<RecordCard entry={entry()} />);
    expect(screen.getByText("Week 6 · 6 to 12 Oct")).toBeInTheDocument();
    expect(screen.getByText("Drew route maps for 3 commuting corridors")).toBeInTheDocument();
    expect(screen.getByText("6 h")).toBeInTheDocument();
    expect(screen.getByText("Verified").closest("[data-status]")).toHaveAttribute(
      "data-status",
      "verified",
    );
    expect(screen.getByText("Visualization · verified 14 Oct 2026")).toBeInTheDocument();
  });

  test("F5.3 returned card shows the owner's note in quotes", () => {
    const returned = entry(
      { weekNo: 7, weekStart: "2026-10-13", weekEnd: "2026-10-19" },
      {
        status: "returned",
        returnNote: "Please attach the cleaned CSV.",
        returnedAt: "2026-10-21T03:00:00Z",
      },
    );
    render(<RecordCard entry={{ ...returned, status: "returned" }} showNote />);
    expect(screen.getByText("“Please attach the cleaned CSV.”")).toBeInTheDocument();
    expect(screen.getByText("Returned")).toBeInTheDocument();
  });

  test("F5.8 marks the selected card and links to the entry", () => {
    render(<RecordCard entry={entry()} selected href="/student/logbook?entry=e6" />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("aria-current", "true");
    expect(link).toHaveAttribute("href", "/student/logbook?entry=e6");
  });
});

describe("VerificationSeal", () => {
  test.each([
    ["signed", "Verified by PaperHouse"],
    ["valid", "Valid record"],
    ["notValid", "Not valid"],
    ["revoked", "Revoked"],
  ] as const)("F6.7 %s seal is labelled %s", (variant, label) => {
    render(<VerificationSeal variant={variant} />);
    expect(screen.getByRole("img", { name: label })).toHaveAttribute("data-variant", variant);
  });

  test("F6.5 seal block shows the signed date and short hash", () => {
    render(<SealBlock signedAt="2026-10-28T09:42:00Z" hash={`a3f9${"0".repeat(56)}c21e`} />);
    expect(screen.getByText("Signed 28 Oct 2026")).toBeInTheDocument();
    expect(screen.getByText("a3f9...c21e")).toBeInTheDocument();
  });
});

describe("ChangeDiffTable", () => {
  const diffs: Schemas["VerifyDiff"][] = [
    {
      path: "projects[0].entries[5].minutes",
      context: "Mapping student commuting patterns in Greater Jakarta · Week 6 · 6 to 12 Oct",
      label: "Hours",
      before: "6 h",
      after: "9 h",
    },
    {
      path: "projects[0].entries[5].role",
      context: "Mapping student commuting patterns in Greater Jakarta · Week 6 · 6 to 12 Oct",
      label: "Role",
      before: "Visualization",
      after: "Visualization",
    },
  ];

  test("F6.7 shows the changed field with old and new values", () => {
    render(<ChangeDiffTable diffs={diffs} beforeLabel="Signed 28 Oct 2026" />);
    expect(screen.getByRole("columnheader", { name: "Signed 28 Oct 2026" })).toBeInTheDocument();
    const row = screen.getByRole("rowheader", { name: /Hours/ }).closest("tr")!;
    expect(row).toHaveAttribute("data-changed", "true");
    expect(within(row).getByText("6 h")).toBeInTheDocument();
    expect(within(row).getByText("9 h")).toBeInTheDocument();
    expect(within(row).getByText("Changed")).toBeInTheDocument();
  });

  test("F6.7 unchanged fields read Same", () => {
    render(<ChangeDiffTable diffs={diffs} beforeLabel="Signed" />);
    const row = screen.getByRole("rowheader", { name: "Role" }).closest("tr")!;
    expect(row).not.toHaveAttribute("data-changed");
    expect(within(row).getByText("Same")).toBeInTheDocument();
  });

  test("F6.7 groups diffs by record context", () => {
    expect(groupDiffs(diffs)).toHaveLength(1);
    expect(groupDiffs([...diffs, { ...diffs[0], path: "x", context: "Other" }])).toHaveLength(2);
  });
});

describe("VersionHistory", () => {
  const base = {
    roles: [],
    startDate: "2026-09-01",
    endDate: "2026-10-27",
    weekCount: 8,
    recognition: { acknowledgement: true, certificate: false },
  };
  const versions: Schemas["AgreementVersion"][] = [
    {
      ...base,
      versionNo: 2,
      status: "sent",
      hoursPerWeek: 6,
      createdAt: "2026-08-31T02:00:00Z",
      sentAt: "2026-08-31T02:00:00Z",
    },
    {
      ...base,
      versionNo: 1,
      status: "change_requested",
      hoursPerWeek: 8,
      createdAt: "2026-08-29T02:00:00Z",
      sentAt: "2026-08-30T02:00:00Z",
      changeRequestedAt: "2026-08-30T09:00:00Z",
      changeNote: "Lowered so it fits around midterms.",
    },
  ];
  const names = { owner: "Dr. Rina Kartika", student: "Nadia Putri" };

  test("F4.5 the student sees every version and the change request", () => {
    expect(
      historyItems(versions, "student", names).map((i) => `${i.title} | ${i.caption}`),
    ).toEqual([
      "Version 2 · 6 h/week | Sent 31 Aug 2026 by Dr. Rina Kartika",
      "Change requested | 30 Aug 2026 by you",
      "Version 1 · 8 h/week | Sent 30 Aug 2026",
    ]);
  });

  test("F4.5 the owner sees who asked for the change and the note", () => {
    const [, change] = historyItems(versions, "owner", names);
    expect(change.title).toBe("Change requested by Nadia Putri");
    expect(change.caption).toBe('30 Aug 2026 · "Lowered so it fits around midterms."');
  });
});
