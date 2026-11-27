import { delay, HttpResponse } from "msw";
import { mockViewState } from "./persona";

export const apiPath = (path: string) => `*/api/v1${path}`;

export function apiError(
  status: number,
  code: string,
  message: string,
  fields?: Record<string, string>,
) {
  return HttpResponse.json({ error: { code, message, fields, requestId: "mock" } }, { status });
}

export async function viewStateResponse() {
  const state = mockViewState();
  if (state === "loading") await delay("infinite");
  if (state === "error") return apiError(503, "unavailable", "Service unavailable.");
  return state === "empty" ? "empty" : null;
}
