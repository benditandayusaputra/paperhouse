import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import type { PublicNeed } from "@/components/domain/project-body";
import { timelineItems } from "./my-applications";
import type { StudentApplication } from "./queries";
import { ApplicationStatusBadge, ApplicationTimeline } from "./status";
import { NeedApplyAction } from "./student-project";

afterEach(cleanup);

const application: StudentApplication = {
  id: "a1",
  status: "submitted",
  need: { id: "n1", title: "Research assistant, data collection", type: "assistant" },
  project: { id: "p1", slug: "commuting", title: "Mapping student commuting patterns" },
  owner: { id: "o1", name: "Dr. Rina Kartika", initials: "RK" },
  matchPercent: 92,
  submittedAt: "2026-08-24T03:12:00Z",
  timeline: [{ status: "submitted", label: "Submitted", at: "2026-08-24T03:12:00Z" }],
  canWithdraw: true,
};

const need: PublicNeed = {
  id: "n1",
  projectId: "p1",
  type: "assistant",
  title: "Research assistant, data collection",
  status: "open",
  filledSlots: 0,
  slots: 2,
  createdAt: "2026-08-20T00:00:00Z",
  source: "form",
  matchPercent: 92,
};

describe("application status", () => {
  test.each([
    ["submitted", "Submitted"],
    ["shortlisted", "Shortlisted"],
    ["accepted", "Accepted"],
    ["declined", "Declined"],
    ["withdrawn", "Withdrawn"],
  ] as const)("F3.4 %s badge shows an icon and its text", (status, label) => {
    render(<ApplicationStatusBadge status={status} />);
    expect(screen.getByText(label).querySelector("svg")).not.toBeNull();
  });

  test("F3.4 an open application ends with an upcoming decision step", () => {
    render(<ApplicationTimeline items={timelineItems(application)} />);
    expect(screen.getByText("Submitted")).toBeInTheDocument();
    expect(screen.getByText("24 Aug 2026")).toBeInTheDocument();
    expect(screen.getByText("Decision")).toHaveClass("text-text-muted");
  });

  test("F3.4 an accepted application shows the next step", () => {
    const accepted: StudentApplication = {
      ...application,
      status: "accepted",
      canWithdraw: false,
      timeline: [
        ...application.timeline,
        {
          status: "accepted",
          label: "Accepted",
          at: "2026-08-30T03:00:00Z",
          hint: "Next: review the Research Agreement.",
        },
      ],
    };
    render(<ApplicationTimeline items={timelineItems(accepted)} />);
    expect(screen.getByText("Next: review the Research Agreement.")).toBeInTheDocument();
    expect(screen.queryByText("Decision")).toBeNull();
  });
});

describe("C3 need action", () => {
  test("F3.2 an open need shows the match and an apply link to the sheet", () => {
    render(<NeedApplyAction need={need} />);
    expect(screen.getByText("92% skill match")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: `Apply: ${need.title}` })).toHaveAttribute(
      "href",
      "?apply=n1",
    );
  });

  test("F3.5 a need I applied to shows my application instead of Apply", () => {
    render(
      <NeedApplyAction
        need={{
          ...need,
          myApplication: { id: "a1", status: "submitted", submittedAt: "2026-08-24T03:12:00Z" },
        }}
      />,
    );
    expect(screen.getByText("Applied 24 Aug 2026")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View application" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Apply/ })).toBeNull();
  });

  test("F3.7 a filled need cannot be applied to", () => {
    render(<NeedApplyAction need={{ ...need, status: "filled" }} />);
    expect(screen.getByText("Filled")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });
});
