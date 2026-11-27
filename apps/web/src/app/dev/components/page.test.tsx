import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import ComponentsCatalog from "./page";

afterEach(cleanup);

test("catalog renders every design system section", () => {
  render(<ComponentsCatalog />);
  for (const title of [
    "Color",
    "Typography",
    "Spacing and radius",
    "Elevation",
    "Grid",
    "Icons",
    "Buttons",
    "Inputs",
    "Badges and chips",
  ]) {
    expect(screen.getByRole("heading", { level: 2, name: title })).toBeInTheDocument();
  }
});
