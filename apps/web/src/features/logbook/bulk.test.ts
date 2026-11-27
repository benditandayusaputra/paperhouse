import { describe, expect, test } from "vitest";
import { bulkFailureText, type QueueItem } from "./queries";

const item = { entry: { weekNo: 3 }, student: { name: "Nadia Putri" } } as QueueItem;

describe("bulk verify", () => {
  test("F5.4 per-item failures explain why an entry was not verified", () => {
    expect(bulkFailureText(item, "cannot_verify_own_entry")).toBe(
      "Week 3 for Nadia Putri was not verified: you cannot verify your own entry.",
    );
    expect(bulkFailureText(item, "weird")).toBe(
      "Week 3 for Nadia Putri was not verified: something went wrong, try again.",
    );
  });
});
