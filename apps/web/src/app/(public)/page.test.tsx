import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import Home from "./page";

test("A1 landing leads to sign-in and to the demo verify page", () => {
  render(<Home />);
  expect(
    screen.getByRole("heading", {
      level: 1,
      name: "Find research roles. Prove every contribution.",
    }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Sign in with campus Google" })).toHaveAttribute(
    "href",
    "/signin",
  );
  expect(screen.getByRole("link", { name: "See how verification works" })).toHaveAttribute(
    "href",
    "/verify/nadia-putri-7f3k9q",
  );
});
