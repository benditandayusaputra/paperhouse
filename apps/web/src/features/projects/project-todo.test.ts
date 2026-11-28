import { expect, test } from "vitest";
import { sortTodos, type TodoItem } from "./project-todo";

const item = (kind: TodoItem["kind"]): TodoItem => ({ id: kind, kind, text: kind, href: "/" });

test("F4 owner to do puts agreement work before applications and logs", () => {
  const sorted = sortTodos([
    item("review_log"),
    item("review_application"),
    item("complete_agreement"),
    item("revise_agreement"),
  ]);
  expect(sorted.map((i) => i.kind)).toEqual([
    "revise_agreement",
    "complete_agreement",
    "review_application",
    "review_log",
  ]);
});
