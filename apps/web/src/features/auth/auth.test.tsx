import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { NotAllowedCard } from "./not-allowed";
import { safeReturnTo } from "./return-to";

afterEach(cleanup);

describe("NotAllowedPage", () => {
  test("F1_3 shows the blocked email", () => {
    render(
      <NotAllowedCard
        blocked={{
          email: "nadia.putri@gmail.com",
          domain: "gmail.com",
          allowedDomains: ["student.demo.ac.id", "demo.ac.id"],
        }}
      />,
    );
    expect(screen.getByText("nadia.putri@gmail.com")).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /gmail\.com Not allowed/ })).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /student\.demo\.ac\.id Allowed/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Use a campus account" })).toHaveAttribute(
      "href",
      "/signin",
    );
  });

  test("F1_2 still explains the rule when the details have expired", () => {
    render(<NotAllowedCard />);
    expect(
      screen.getByRole("heading", { name: "This email domain is not on the campus list yet" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});

describe("safeReturnTo", () => {
  test("F1.1 keeps same-site paths and drops anything else", () => {
    expect(safeReturnTo("/owner/projects?view=cards")).toBe("/owner/projects?view=cards");
    expect(safeReturnTo("//evil.example")).toBeUndefined();
    expect(safeReturnTo("https://evil.example")).toBeUndefined();
    expect(safeReturnTo("/\\evil")).toBeUndefined();
    expect(safeReturnTo(null)).toBeUndefined();
  });
});
