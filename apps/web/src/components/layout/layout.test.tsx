import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render as baseRender, screen, within } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { afterEach, describe, expect, test } from "vitest";
import { Sidebar } from "./sidebar";
import { TabBar } from "./tab-bar";
import { TopBar } from "./top-bar";

const person = { initials: "RK", name: "Dr. Rina Kartika", sub: "rina.kartika@demo.ac.id" };

afterEach(cleanup);

function render(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const result = baseRender(ui, { wrapper });
  return { ...result, rerender: (next: ReactElement) => result.rerender(next) };
}

describe("Sidebar", () => {
  test("marks the active owner item and shows the role switch", () => {
    render(<Sidebar role="owner" active="verify" person={person} />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Verify logs" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByText("Viewing as")).toBeInTheDocument();
  });

  test("hides the role switch for admins", () => {
    render(<Sidebar role="admin" active="domains" person={person} />);
    expect(screen.queryByText("Viewing as")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Campus domains" })).toHaveAttribute(
      "href",
      "/admin/domains",
    );
  });
});

describe("TabBar", () => {
  test("shows the owner tabs and a More menu", () => {
    render(<TabBar role="owner" active="home" />);
    for (const label of ["Home", "Projects", "Verify", "Applicants"]) {
      expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
    }
    expect(screen.getByRole("button", { name: "More" })).toBeInTheDocument();
  });
});

describe("TopBar", () => {
  test("shows Post a need only for owners", () => {
    const { rerender } = render(<TopBar role="owner" title="Home" unreadCount={3} />);
    expect(screen.getByRole("link", { name: "Post a need" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Notifications, 3 unread" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Notifications, 3 unread" })).toHaveAttribute(
      "href",
      "/notifications",
    );
    rerender(<TopBar role="student" title="Home" />);
    expect(screen.queryByRole("link", { name: "Post a need" })).not.toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Search" })).toHaveAttribute("name", "q");
  });
});
