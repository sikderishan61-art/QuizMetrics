import { analysisFixture, csvFile, jsonResponse } from "../../test/fixtures";
import { analyseCsv, isAnalysisResponse } from "../analysisService";
import { request } from "../apiClient";
import { ApiError, getErrorHint } from "../apiError";

afterEach(() => vi.unstubAllGlobals());

const stubFetch = (impl: () => Promise<Response>) => vi.stubGlobal("fetch", vi.fn(impl));
const textResponse = (status: number, body = "") =>
  new Response(body, { status, headers: { "Content-Type": "text/plain" } });

/** The shapes the real backend documents in tests/test_analysis_endpoint.py. */
const envelope = (code: string, message: string, details: unknown = null) => ({
  error: { code, message, details },
});

describe("backend unreachable", () => {
  it.each([502, 503, 504])("treats a bodiless proxy %i as 'could not reach the server'", async (status) => {
    stubFetch(async () => textResponse(status));
    const error = await analyseCsv(csvFile(), {}).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: "network", status, message: "Could not reach the server." });
    expect(getErrorHint(error as ApiError)).toMatch(/server is running/);
  });

  it("does not mistake a backend 5xx that carries the error envelope for a network problem", async () => {
    stubFetch(async () => jsonResponse(envelope("internal_error", "An unexpected error occurred."), 500));
    const error = await analyseCsv(csvFile(), {}).catch((e: unknown) => e);
    expect(error).toMatchObject({ kind: "http", status: 500, code: "internal_error" });
  });

  it("keeps a non-gateway failure without an envelope as 'unexpected'", async () => {
    stubFetch(async () => textResponse(500, "Internal Server Error"));
    const error = await analyseCsv(csvFile(), {}).catch((e: unknown) => e);
    expect(error).toMatchObject({ kind: "unexpected", status: 500 });
  });
});

describe("documented backend errors reach the UI intact", () => {
  it.each([
    [400, "invalid_encoding"],
    [405, "method_not_allowed"],
    [411, "length_required"],
    [413, "file_too_large"],
    [415, "unsupported_media_type"],
    [422, "empty_file"],
    [422, "no_data_rows"],
    [422, "too_many_rows"],
    [422, "analysis_not_possible"],
  ])("HTTP %i %s", async (status, code) => {
    stubFetch(async () => jsonResponse(envelope(code, "Backend message."), status));
    const error = await analyseCsv(csvFile(), {}).catch((e: unknown) => e);
    expect(error).toMatchObject({ kind: "http", status, code, message: "Backend message." });
  });
});

describe("timeouts and cancellation", () => {
  /** A fetch that never answers but honours abort, like the real one. */
  function hangingFetch() {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: unknown, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
          }),
      ),
    );
  }

  it("gives up with a 'timeout' error when the server never answers", async () => {
    hangingFetch();
    const error = await request("/x", { timeoutMs: 20 }).catch((e: unknown) => e);
    expect(error).toMatchObject({ kind: "timeout", message: "The server took too long to respond." });
    expect(getErrorHint(error as ApiError)).toMatch(/Try again/);
  });

  it("reports caller cancellation as 'aborted', not as a timeout", async () => {
    hangingFetch();
    const controller = new AbortController();
    const pending = request("/x", { signal: controller.signal, timeoutMs: 5_000 }).catch((e: unknown) => e);
    controller.abort();
    expect(await pending).toMatchObject({ kind: "aborted" });
  });

  it("does not leave the timer running after a normal answer", async () => {
    vi.useFakeTimers();
    try {
      stubFetch(async () => jsonResponse({ ok: true }));
      await request("/x", { timeoutMs: 1_000 });
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("response shape guard", () => {
  it("accepts the documented response", () => {
    expect(isAnalysisResponse(analysisFixture)).toBe(true);
  });

  it.each([
    ["an unrelated JSON object", { hello: "world" }],
    ["an array", []],
    ["a missing section", { ...analysisFixture, topics: undefined }],
    ["questions that are not a list", { ...analysisFixture, questions: {} }],
    ["an anonymous_students block without a table", { ...analysisFixture, anonymous_students: { sufficient: true } }],
  ])("rejects %s", (_name, body) => {
    expect(isAnalysisResponse(body)).toBe(false);
  });

  it("turns a 200 from the wrong server into a clear error instead of a broken dashboard", async () => {
    stubFetch(async () => jsonResponse({ status: "ok" }));
    const error = await analyseCsv(csvFile(), {}).catch((e: unknown) => e);
    expect(error).toMatchObject({ kind: "unexpected" });
    expect((error as ApiError).message).toMatch(/not in the expected format/);
  });
});
