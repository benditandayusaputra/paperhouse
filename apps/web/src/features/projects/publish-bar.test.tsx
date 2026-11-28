import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { PublishBar, type PublishAction } from "./publish-bar";
import type { OwnerProject } from "./queries";

const project = {
  id: "p1",
  title: "Mapping student commuting patterns",
  needs: [{ id: "n1" }, { id: "n2" }],
} as unknown as OwnerProject;

function action(publish = vi.fn()) {
  return { publish, mutation: { isPending: false } } as unknown as PublishAction;
}

test("F2 sticky publish bar publishes the project once the panel scrolls away", () => {
  const publish = vi.fn();
  render(<PublishBar project={project} action={action(publish)} visible />);
  const bar = screen.getByRole("region", { name: "Publish project" });
  expect(bar).not.toHaveAttribute("inert");
  expect(screen.getByText("2 needs")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Publish project" }));
  expect(publish).toHaveBeenCalledOnce();
});

test("F2 sticky publish bar is inert while the publish panel is on screen", () => {
  const { container } = render(<PublishBar project={project} action={action()} visible={false} />);
  expect(container.querySelector("[data-visible]")).toHaveAttribute("inert");
});
