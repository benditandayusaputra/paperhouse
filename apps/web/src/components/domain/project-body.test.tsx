import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render as baseRender, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test } from "vitest";
import { ProjectBody, type PublicProject } from "./project-body";

afterEach(cleanup);

function render(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  return baseRender(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const project: PublicProject = {
  id: "p1",
  slug: "mapping-student-commuting-patterns-in-greater-jakarta-7f3k",
  title: "Mapping student commuting patterns in Greater Jakarta",
  abstract: "We map how students travel to campus.",
  status: "open",
  faculty: "Faculty of Computing",
  campus: "Universitas Demo Nusantara",
  program: "Information Systems",
  startDate: "2026-09-01",
  endDate: "2026-10-27",
  owner: {
    id: "o1",
    name: "Dr. Rina Kartika",
    initials: "RK",
    title: "Lecturer in Information Systems",
  },
  needs: [
    {
      id: "n1",
      projectId: "p1",
      type: "assistant",
      status: "open",
      source: "form",
      title: "Research assistant, data collection",
      creditRoles: ["investigation"],
      skills: ["Survey design"],
      hoursPerWeek: 6,
      durationWeeks: 8,
      slots: 2,
      filledSlots: 0,
      workMode: "both",
      applyBy: "2026-08-29",
      recognition: {
        acknowledgement: true,
        certificate: false,
        text: "Named in acknowledgements.",
      },
      createdAt: "2026-08-01T00:00:00Z",
    },
    {
      id: "n2",
      projectId: "p1",
      type: "resources",
      status: "open",
      source: "form",
      title: "GPS loggers",
      resourceItem: "GPS logger",
      resourceQtyNeeded: 2,
      resourceQtyOffered: 1,
      filledSlots: 0,
      createdAt: "2026-08-01T00:00:00Z",
    },
  ],
  summary: {
    assistantSlots: 2,
    informantsOpen: 0,
    informantsTarget: 0,
    resourcesOffered: 1,
    resourcesNeeded: 2,
  },
};

describe("ProjectBody", () => {
  test("F2.5 public mode shows the project, its needs and the summary box", () => {
    render(<ProjectBody project={project} />);
    expect(screen.getByRole("heading", { level: 1, name: project.title })).toBeInTheDocument();
    expect(screen.getByText("Open")).toBeInTheDocument();
    expect(
      screen.getByText("Faculty of Computing · Universitas Demo Nusantara"),
    ).toBeInTheDocument();
    expect(screen.getByText("Lecturer in Information Systems · Project owner")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Research assistant, data collection" }),
    ).toBeInTheDocument();
    expect(screen.getByText("2 of 2 slots open")).toBeInTheDocument();
    expect(screen.getByText("Recognition: named in acknowledgements.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in to apply" })).toHaveAttribute(
      "href",
      `/signin?returnTo=${encodeURIComponent(`/student/projects/${project.slug}`)}`,
    );
    expect(screen.getByText("2 needed · 1 offered")).toBeInTheDocument();
    expect(screen.getByText("2 slots")).toBeInTheDocument();
    expect(screen.getByText("1 of 2")).toBeInTheDocument();
    expect(screen.getByText("1 Sep to 27 Oct 2026")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Breadcrumb" })).not.toBeInTheDocument();
  });

  test("F3 student mode shows the breadcrumb and the caller's need action", () => {
    render(
      <ProjectBody
        project={project}
        mode="student"
        needAction={(need) => (need.type === "assistant" ? <button>Apply</button> : null)}
      />,
    );
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Apply" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Sign in to apply" })).not.toBeInTheDocument();
  });
});
