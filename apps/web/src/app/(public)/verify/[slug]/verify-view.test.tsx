import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { apiText } from "@/components/domain/verify-checks";
import type { VerifyResult } from "@/features/verify/queries";
import { translate } from "@/i18n/translate";
import { VerifyView } from "./verify-view";

afterEach(cleanup);

const technical = {
  link: "https://paperhouse.demo/p/nadia-putri-7f3k9q",
  recordHash: "a3f9000000000000000000000000000000000000000000000000000000c21e",
  currentHash: "71be00000000000000000000000000000000000000000000000000000d94",
  signedAt: "2026-10-28T09:42:00Z",
  keys: [],
};

function result(overrides: Partial<VerifyResult>): VerifyResult {
  return {
    status: "changed",
    headline: "This record changed after it was signed",
    subline: "Something was edited after 28 Oct 2026.",
    checks: [
      {
        key: "unchanged",
        result: "fail",
        title: "Changed after signing",
        detail: "1 field changed on 3 Nov 2026.",
      },
    ],
    diff: [
      {
        path: "projects[0].entries[5].minutes",
        label: "Hours",
        context: "Week 6",
        before: "6 h",
        after: "9 h",
      },
    ],
    advice: "Ask the student to re-sign their portfolio.",
    checkedAt: "2026-11-26T07:07:00Z",
    technical,
    ...overrides,
  };
}

describe("VerifyView", () => {
  test("F6.7 changed renders the API headline, checks, diff and advice", () => {
    render(<VerifyView slug="nadia-putri-7f3k9q" data={result({})} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "This record changed after it was signed" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Changed after signing")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Week 6" })).toBeInTheDocument();
    expect(screen.getByText("6 h")).toBeInTheDocument();
    expect(screen.getByText("9 h")).toBeInTheDocument();
    expect(screen.getByText("Ask the student to re-sign their portfolio.")).toBeInTheDocument();
  });

  test("F6.7 invalid_signature uses the changed layout without a diff table", () => {
    render(
      <VerifyView
        slug="nadia-putri-7f3k9q"
        data={result({
          status: "invalid_signature",
          headline: "This record's signature does not match",
          diff: undefined,
        })}
      />,
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "This record's signature does not match" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Not valid")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "What changed" })).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  test("F6.7 revoked shows the API copy and no diff", () => {
    render(
      <VerifyView
        slug="nadia-putri-7f3k9q"
        data={result({
          status: "revoked",
          headline: "This link was revoked by the student",
          checks: [
            {
              key: "linkActive",
              result: "fail",
              title: "Link revoked",
              detail: "The record is no longer shown.",
            },
          ],
          diff: undefined,
          technical: { link: technical.link, currentHash: null },
        })}
      />,
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "This link was revoked by the student" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Link revoked")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});

test("apiText translates API sentences that carry a date or count", () => {
  const id = (key: string, vars?: Record<string, string | number>) => translate("id", key, vars);
  const en = (key: string, vars?: Record<string, string | number>) => translate("en", key, vars);
  expect(apiText(id, "Unchanged since 28 Oct 2026")).toBe("Tidak berubah sejak 28 Oct 2026");
  expect(apiText(id, "1 field changed on 3 Nov 2026.")).toBe("1 kolom berubah pada 3 Nov 2026.");
  expect(apiText(en, "2 fields changed after 28 Oct 2026.")).toBe(
    "2 fields changed after 28 Oct 2026.",
  );
  expect(apiText(id, "Link active")).toBe("Tautan aktif");
});
