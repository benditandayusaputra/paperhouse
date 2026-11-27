import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { NeedCard, type NeedView } from "./need-card";

afterEach(cleanup);

const assistant: NeedView = {
  type: "assistant",
  title: "Research assistant, data collection",
  creditRoles: ["investigation", "data_curation"],
  skills: ["Survey design"],
  hoursPerWeek: 6,
  durationWeeks: 8,
  slots: 2,
  filledSlots: 0,
  workMode: "both",
  applyBy: "2026-08-29",
};
const project = { title: "Mapping student commuting patterns in Greater Jakarta" };
const owner = { name: "Dr. Rina Kartika" };

describe("NeedCard", () => {
  test("F2.3 shows an assistant need as students see it on Explore", () => {
    render(
      <NeedCard
        need={assistant}
        project={project}
        owner={owner}
        actions={<button>Apply</button>}
      />,
    );
    const card = screen.getByRole("article");
    expect(
      within(card).getByRole("heading", { level: 2, name: assistant.title }),
    ).toBeInTheDocument();
    expect(within(card).getByText("Assistant")).toBeInTheDocument();
    expect(within(card).getByText("2 slots open")).toBeInTheDocument();
    expect(within(card).getByText(`${project.title} · ${owner.name}`)).toBeInTheDocument();
    expect(within(card).getByText("Investigation")).toBeInTheDocument();
    expect(within(card).getByText("Data curation")).toBeInTheDocument();
    expect(within(card).getByText("6 h/week · 8 weeks · Onsite and remote")).toBeInTheDocument();
    expect(within(card).getByText("Apply by 29 Aug 2026")).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Apply" })).toBeInTheDocument();
  });

  test("F3.2 shows the skill match only when the API sends it", () => {
    const { rerender } = render(<NeedCard need={assistant} project={project} owner={owner} />);
    expect(screen.queryByText(/skill match/)).not.toBeInTheDocument();
    rerender(<NeedCard need={assistant} project={project} owner={owner} matchPercent={92} />);
    expect(screen.getByText("92% skill match")).toBeInTheDocument();
  });

  test("F2.2 informant need shows open of target and session details", () => {
    render(
      <NeedCard
        need={{
          type: "informant",
          title: "Commuting students",
          informantTarget: 20,
          informantConsented: 6,
          sessionMinutes: 45,
          informantMode: "both",
        }}
        project={project}
        owner={owner}
        href="/student/projects/x"
      />,
    );
    expect(screen.getByText("14 of 20 open")).toBeInTheDocument();
    expect(
      screen.getByText("One 45-minute interview each · Online or at campus"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Commuting students" })).toHaveAttribute(
      "href",
      "/student/projects/x",
    );
  });
});
