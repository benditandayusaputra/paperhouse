import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import { handlers } from "@/mocks/handlers";
import { createApiClient } from "./client";

const server = setupServer(...handlers);
const baseUrl = "http://localhost/api/v1";
const expired = () =>
  HttpResponse.json(
    { error: { code: "token_expired", message: "Session expired.", requestId: "t" } },
    { status: 401 },
  );

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  server.resetHandlers();
  document.cookie = "ph_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT";
});
afterAll(() => server.close());

test("GET /me returns the student persona from the mocks", async () => {
  const { data } = await createApiClient({ baseUrl }).GET("/me");
  expect(data?.data.name).toBe("Nadia Putri");
});

test("non-GET requests carry the CSRF cookie as X-CSRF-Token", async () => {
  document.cookie = "ph_csrf=abc123";
  let seen: string | null = null;
  server.use(
    http.post(`${baseUrl}/auth/logout`, ({ request }) => {
      seen = request.headers.get("X-CSRF-Token");
      return new HttpResponse(null, { status: 204 });
    }),
  );
  await createApiClient({ baseUrl }).POST("/auth/logout");
  expect(seen).toBe("abc123");
});

test("an expired token is refreshed once and the request retried", async () => {
  let calls = 0;
  server.use(
    http.get(`${baseUrl}/me`, () =>
      ++calls === 1 ? expired() : HttpResponse.json({ data: { name: "Again" } }),
    ),
  );
  const onUnauthenticated = vi.fn();
  const { data } = await createApiClient({ baseUrl, onUnauthenticated }).GET("/me");
  expect(calls).toBe(2);
  expect(data?.data.name).toBe("Again");
  expect(onUnauthenticated).not.toHaveBeenCalled();
});

test("a second 401 after refresh sends the user to sign in", async () => {
  server.use(http.get(`${baseUrl}/me`, expired));
  const onUnauthenticated = vi.fn();
  const { response } = await createApiClient({ baseUrl, onUnauthenticated }).GET("/me");
  expect(response.status).toBe(401);
  expect(onUnauthenticated).toHaveBeenCalledOnce();
});

test("a failed refresh sends the user to sign in without retrying", async () => {
  let calls = 0;
  server.use(
    http.get(`${baseUrl}/me`, () => {
      calls++;
      return expired();
    }),
    http.post(`${baseUrl}/auth/refresh`, () =>
      HttpResponse.json(
        { error: { code: "session_revoked", message: "Sign in again.", requestId: "t" } },
        { status: 401 },
      ),
    ),
  );
  const onUnauthenticated = vi.fn();
  await createApiClient({ baseUrl, onUnauthenticated }).GET("/me");
  expect(calls).toBe(1);
  expect(onUnauthenticated).toHaveBeenCalledOnce();
});

test("an invalid session token sends the user to sign in", async () => {
  server.use(
    http.get(`${baseUrl}/me`, () =>
      HttpResponse.json(
        { error: { code: "unauthenticated", message: "Sign in to continue.", requestId: "t" } },
        { status: 401 },
      ),
    ),
  );
  const onUnauthenticated = vi.fn();
  const { response } = await createApiClient({ baseUrl, onUnauthenticated }).GET("/me");
  expect(response.status).toBe(401);
  expect(onUnauthenticated).toHaveBeenCalledOnce();
});

test("a request that never answers fails after the timeout instead of loading forever", async () => {
  server.use(http.get(`${baseUrl}/me`, () => new Promise<never>(() => {})));
  await expect(createApiClient({ baseUrl, timeoutMs: 50 }).GET("/me")).rejects.toMatchObject({
    name: "TimeoutError",
  });
});
