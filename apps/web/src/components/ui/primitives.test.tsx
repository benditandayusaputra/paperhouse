import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { Badge } from "./badge";
import { Button } from "./button";
import { Field } from "./field";
import { Input } from "./input";

afterEach(cleanup);

describe("Button", () => {
  test("applies the variant classes", () => {
    render(
      <>
        <Button>Apply</Button>
        <Button variant="destructive">Revoke link</Button>
      </>,
    );
    expect(screen.getByRole("button", { name: "Apply" })).toHaveClass("bg-paper-blue");
    expect(screen.getByRole("button", { name: "Revoke link" })).toHaveClass("bg-returned");
  });

  test("keeps the label and disables itself while loading", () => {
    render(<Button loading>Apply</Button>);
    const button = screen.getByRole("button", { name: "Apply" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
  });

  test("renders a link when asChild is set", () => {
    render(
      <Button asChild>
        <a href="#post-a-need">Post a need</a>
      </Button>,
    );
    expect(screen.getByRole("link", { name: "Post a need" })).toHaveClass("bg-paper-blue");
  });
});

describe("Field", () => {
  test("links the label, hint and error to the control", () => {
    render(
      <Field label="Hours" hint="Per week" error="Enter between 1 and 40 hours">
        <Input />
      </Field>,
    );
    const input = screen.getByLabelText("Hours");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Enter between 1 and 40 hours Per week");
    expect(
      screen.getByText("Enter between 1 and 40 hours").closest("p")?.querySelector("svg"),
    ).not.toBeNull();
  });

  test("is valid without an error", () => {
    render(
      <Field label="Full name">
        <Input />
      </Field>,
    );
    const input = screen.getByLabelText("Full name");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input).not.toHaveAttribute("aria-describedby");
    expect(input).not.toHaveAttribute("aria-required");
  });

  test("marks a required field with an asterisk and aria-required", () => {
    render(
      <Field label="Project title" required>
        <Input />
      </Field>,
    );
    const input = screen.getByLabelText("Project title");
    expect(input).toHaveAttribute("aria-required", "true");
    const mark = screen.getByText("Project title").querySelector("[data-required-mark]");
    expect(mark).toHaveAttribute("aria-hidden", "true");
  });
});

describe("Badge", () => {
  test.each([
    ["verified", "Verified", "text-verified"],
    ["pending", "Pending", "text-pending"],
    ["returned", "Returned", "text-returned"],
    ["revoked", "Revoked", "text-returned"],
    ["ai", "AI-drafted", "text-ai"],
  ] as const)("%s shows an icon and its text", (status, label, colour) => {
    render(<Badge status={status} />);
    const badge = screen.getByText(label);
    expect(badge).toHaveClass(colour);
    expect(badge.querySelector("svg")).not.toBeNull();
  });
});
