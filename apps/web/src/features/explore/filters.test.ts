import { describe, expect, test } from "vitest";
import { filtersToSearch, hasFilters, parseFilters } from "./filters";

describe("explore filters", () => {
  test("F3.1 reads filters from the query string and ignores unknown values", () => {
    const filters = parseFilters(
      new URLSearchParams(
        "q=commuting&type=assistant,bogus,informant&maxHours=6&maxWeeks=99&workMode=remote&sort=newest&page=2",
      ),
    );
    expect(filters).toMatchObject({
      q: "commuting",
      types: ["assistant", "informant"],
      maxHours: 6,
      maxWeeks: undefined,
      workMode: "remote",
      sort: "newest",
      page: 2,
    });
    expect(hasFilters(filters)).toBe(true);
  });

  test("F3.1 best match is the default sort and is left out of the URL", () => {
    const filters = parseFilters(new URLSearchParams(""));
    expect(filters.sort).toBe("match");
    expect(hasFilters(filters)).toBe(false);
    expect(filtersToSearch(filters)).toBe("");
  });

  test("F3.1 writes types comma separated so the API can split them", () => {
    const filters = parseFilters(new URLSearchParams("type=assistant,funds&skill=Python"));
    expect(filtersToSearch(filters)).toBe("type=assistant%2Cfunds&skill=Python");
  });
});
