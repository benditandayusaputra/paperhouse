import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { NotificationsMenu } from "./notifications-menu";
import type { Notification } from "./queries";

afterEach(cleanup);

function item(id: string, title: string, readAt: string | null): Notification {
  return {
    id,
    kind: "entry_verified",
    tone: "ok",
    title,
    body: "Mapping student commuting patterns in Greater Jakarta",
    link: "/student/portfolio",
    readAt,
    createdAt: "2026-10-14T02:10:00Z",
  };
}

describe("NotificationsMenu", () => {
  test("F10.2 the dropdown groups new and earlier and offers Mark all as read", () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(["notifications", 10], {
      data: [
        item("n1", "Week 6 verified and signed", null),
        item("n2", "Week 5 verified and signed", "2026-10-10T02:00:00Z"),
      ],
      meta: { page: 1, pageSize: 10, total: 2, unread: 1 },
    });
    render(
      <QueryClientProvider client={client}>
        <NotificationsMenu unreadCount={1} />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Notifications, 1 unread" }));
    const menu = screen.getByRole("dialog", { name: "Notifications" });
    expect(within(menu).getByText("1 new")).toBeInTheDocument();
    expect(within(menu).getByRole("heading", { name: "New" })).toBeInTheDocument();
    expect(within(menu).getByRole("heading", { name: "Earlier" })).toBeInTheDocument();
    expect(
      within(menu).getByRole("link", { name: /Week 6 verified and signed.*Unread/ }),
    ).toHaveAttribute("href", "/student/portfolio");
    expect(within(menu).getByRole("button", { name: "Mark all as read" })).toBeInTheDocument();
    expect(within(menu).getByRole("link", { name: "See all" })).toHaveAttribute(
      "href",
      "/notifications",
    );
  });
});
