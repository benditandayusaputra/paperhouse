import type { ApiError as ApiErrorBody } from "./types";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
    readonly requestId?: string,
  ) {
    super(message);
  }
}

type Result<T> = { data?: T; error?: unknown; response: Response };

export function unwrap<T>({ data, error, response }: Result<T>): T {
  if (error !== undefined || data === undefined) {
    const body = (error as ApiErrorBody | undefined)?.error;
    throw new ApiError(
      response.status,
      body?.code ?? "internal",
      body?.message ?? "Something went wrong. Try again.",
      body?.fields ?? {},
      body?.requestId,
    );
  }
  return data;
}

export function errorCode(prefix: string, error: unknown) {
  const status = error instanceof ApiError ? error.status : 0;
  return `${prefix}-${status || "NET"}`;
}
