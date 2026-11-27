import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { RouteProgress } from "./route-progress";

const nav = vi.hoisted(() => ({ pathname: "/student/logbook" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

function clickLink(href: string) {
  const link = document.createElement("a");
  link.href = href;
  link.addEventListener("click", (event) => event.preventDefault());
  document.body.append(link);
  act(() => link.click());
  link.remove();
}

const bar = (container: HTMLElement) => container.querySelector("[aria-hidden]");

afterEach(() => {
  nav.pathname = "/student/logbook";
});

describe("route progress", () => {
  test("stays hidden for tab, filter and anchor links on the same page", () => {
    window.history.replaceState(null, "", "/student/logbook?agreement=a1");
    const { container } = render(<RouteProgress />);
    clickLink("/student/logbook?tab=active");
    clickLink("/student/logbook#new");
    expect(bar(container)).toBeNull();
  });

  test("shows for a link to another page and finishes once the page changes", () => {
    window.history.replaceState(null, "", "/student/logbook");
    vi.useFakeTimers();
    const { container, rerender } = render(<RouteProgress />);
    clickLink("/student/explore");
    expect(bar(container)).not.toBeNull();
    nav.pathname = "/student/explore";
    rerender(<RouteProgress />);
    act(() => vi.advanceTimersByTime(400));
    expect(bar(container)).toBeNull();
    vi.useRealTimers();
  });
});
