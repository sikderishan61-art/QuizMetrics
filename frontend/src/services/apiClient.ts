import { ApiError, parseErrorEnvelope } from "./apiError";

/** Base URL without a trailing slash. Empty means "same origin" (Vite proxies /api in dev). */
export function getApiBaseUrl(): string {
  return (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");
}

/** Give up on a request that has had no answer for this long. */
export const REQUEST_TIMEOUT_MS = 60_000;

/**
 * A reverse proxy (including Vite's dev proxy) answers 502/503/504 itself, with no JSON
 * envelope, when it cannot reach the backend. To the user that is "server not reachable".
 */
const GATEWAY_STATUSES = new Set([502, 503, 504]);

export interface RequestOptions {
  method?: "GET" | "POST";
  query?: Record<string, string | number | undefined>;
  body?: FormData;
  signal?: AbortSignal;
  /** Overrides REQUEST_TIMEOUT_MS (used by tests). */
  timeoutMs?: number;
}

export function buildUrl(path: string, query?: RequestOptions["query"]): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) params.set(key, String(value));
  }
  const qs = params.toString();
  return `${getApiBaseUrl()}${path}${qs ? `?${qs}` : ""}`;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

/**
 * Thin fetch wrapper. Resolves with the parsed JSON body on 2xx; otherwise throws ApiError.
 * No Content-Type header is set, so the browser adds the multipart boundary for FormData.
 */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  // One controller covers both the caller's cancellation and our own timeout.
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? REQUEST_TIMEOUT_MS);
  const forwardAbort = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  options.signal?.addEventListener("abort", forwardAbort, { once: true });

  try {
    return await send<T>(path, options, controller.signal);
  } catch (cause) {
    if (timedOut && cause instanceof ApiError && cause.kind === "aborted") {
      throw new ApiError({ kind: "timeout", message: "The server took too long to respond." });
    }
    throw cause;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", forwardAbort);
  }
}

async function send<T>(path: string, options: RequestOptions, signal: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method: options.method ?? "GET",
      body: options.body,
      signal,
      headers: { Accept: "application/json" },
    });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError") {
      throw new ApiError({ kind: "aborted", message: "The request was cancelled." });
    }
    throw new ApiError({
      kind: "network",
      message: "Could not reach the server.",
    });
  }

  const body = await readJson(response);

  if (!response.ok) {
    const envelope = parseErrorEnvelope(body);
    if (envelope) {
      throw new ApiError({
        kind: "http",
        status: response.status,
        code: envelope.code,
        message: envelope.message,
        details: envelope.details,
      });
    }
    if (GATEWAY_STATUSES.has(response.status)) {
      throw new ApiError({
        kind: "network",
        status: response.status,
        message: "Could not reach the server.",
      });
    }
    throw new ApiError({
      kind: "unexpected",
      status: response.status,
      message: `The server returned an unexpected error (HTTP ${response.status}).`,
    });
  }

  if (body === undefined) {
    throw new ApiError({
      kind: "unexpected",
      status: response.status,
      message: "The server sent a response that could not be read.",
    });
  }
  return body as T;
}
