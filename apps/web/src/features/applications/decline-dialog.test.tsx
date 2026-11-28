import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { DeclineDialog, declineReasonProblem } from "./decline-dialog";

test("F3.4 a decline reason needs 5 to 500 characters after trimming", () => {
  expect(declineReasonProblem("  no  ")).not.toBeNull();
  expect(declineReasonProblem("a".repeat(501))).not.toBeNull();
  expect(declineReasonProblem("Slots are filled.")).toBeNull();
});

test("F3.4 declining asks for a reason before it confirms", () => {
  const onConfirm = vi.fn();
  render(
    <DeclineDialog
      open
      onOpenChange={() => undefined}
      title="Decline Nadia Putri?"
      description="Nadia Putri is told the application was declined."
      onConfirm={onConfirm}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Decline" }));
  expect(onConfirm).not.toHaveBeenCalled();
  expect(screen.getByText("Write a reason between 5 and 500 characters.")).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText("Reason"), {
    target: { value: "  We need someone with field experience.  " },
  });
  fireEvent.click(screen.getByRole("button", { name: "Decline" }));
  expect(onConfirm).toHaveBeenCalledWith("We need someone with field experience.");
});
