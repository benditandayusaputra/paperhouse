import createClient, { type Middleware } from "openapi-fetch";
import type { paths } from "./schema";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

type ClientOptions = {
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
  onUnauthenticated?: () => void;
  timeoutMs?: number;
};

export function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie.split("; ").find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : undefined;
}

function withCsrf(request: Request): Request {
  const token = readCookie("ph_csrf");
  if (!SAFE_METHODS.has(request.method) && token) request.headers.set("X-CSRF-Token", token);
  return request;
}

async function errorCode(response: Response): Promise<string | undefined> {
  try {
    const body = await response.clone().json();
    return body?.error?.code;
  } catch {
    return undefined;
  }
}

function redirectToSignIn() {
  if (window.location.pathname === "/signin") return;
  const returnTo = window.location.pathname + window.location.search;
  window.location.assign(`/signin?returnTo=${encodeURIComponent(returnTo)}`);
}

export function createApiClient({
  baseUrl = "/api/v1",
  fetch: baseFetch = (...args) => globalThis.fetch(...args),
  onUnauthenticated = redirectToSignIn,
  timeoutMs = 90_000,
}: ClientOptions = {}) {
  const fetchImpl = (request: Request) =>
    baseFetch(request, {
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)]),
    });
  const originals = new WeakMap<Request, Request>();
  let refreshing: Promise<boolean> | null = null;

  const refresh = () => {
    refreshing ??= fetchImpl(
      withCsrf(new Request(`${baseUrl}/auth/refresh`, { method: "POST", credentials: "include" })),
    )
      .then((r) => r.ok)
      .catch(() => false)
      .finally(() => {
        refreshing = null;
      });
    return refreshing;
  };

  const session: Middleware = {
    onRequest({ request }) {
      const prepared = withCsrf(request);
      originals.set(prepared, prepared.clone());
      return prepared;
    },
    async onResponse({ request, response, schemaPath }) {
      if (response.status !== 401 || schemaPath === "/auth/refresh") return response;
      const code = await errorCode(response);
      if (code === "unauthenticated") {
        onUnauthenticated();
        return response;
      }
      if (code !== "token_expired") return response;
      const original = originals.get(request);
      if (!original || !(await refresh())) {
        onUnauthenticated();
        return response;
      }
      const retried = await fetchImpl(withCsrf(original));
      if (retried.status === 401) onUnauthenticated();
      return retried;
    },
  };

  const client = createClient<paths>({ baseUrl, credentials: "include", fetch: fetchImpl });
  client.use(session);
  return client;
}

export const api = createApiClient();
