import { describe, expect, it } from "vitest";
import { coverInitials, coverTone } from "./project-cover";

describe("project cover fallback", () => {
  it("uses the first letters of the first two words", () => {
    expect(coverInitials("Mapping student commuting patterns")).toBe("MS");
    expect(coverInitials("Chatbot")).toBe("CH");
    expect(coverInitials("  ")).toBe("P");
  });

  it("picks the same token tone for the same title", () => {
    expect(coverTone("Library seat use study")).toBe(coverTone("Library seat use study"));
  });
});
