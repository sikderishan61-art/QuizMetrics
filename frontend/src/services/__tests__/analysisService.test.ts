import { csvFile, jsonResponse, analysisFixture } from "../../test/fixtures";
import { analyseCsv } from "../analysisService";
import {
  ApiError,
  getRequestValidationDetails,
  getValidationReport,
  parseErrorEnvelope,
} from "../apiError";

function mockFetch(impl: (...args: Parameters<typeof fetch>) => Promise<Response>) {
  const spy = vi.fn(impl);
  vi.stubGlobal("fetch", spy);
  return spy;
}

afterEach(() => vi.unstubAllGlobals());

describe("analyseCsv", () => {
  it("POSTs multipart field `file` to /api/v1/analysis and returns the typed body", async () => {
    const fetchSpy = mockFetch(async () => jsonResponse(analysisFixture));
    const result = await analyseCsv(csvFile("a.csv"), {});

    expect(result.overall.percentage).toBe(56.25);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe("/api/v1/analysis");
    expect(init?.method).toBe("POST");
    const body = init?.body as FormData;
    expect((body.get("file") as File).name).toBe("a.csv");
    // The browser must set the multipart boundary itself.
    expect(Object.keys(init?.headers ?? {})).not.toContain("Content-Type");
  });

  it("sends only the options that were provided as query parameters", async () => {
    const fetchSpy = mockFetch(async () => jsonResponse(analysisFixture));
    await analyseCsv(csvFile(), { pass_mark_percent: 60, missing_policy: "zero" });
    const url = new URL(String(fetchSpy.mock.calls[0][0]), "http://localhost");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      pass_mark_percent: "60",
      missing_policy: "zero",
    });
  });

  it("turns the backend error envelope into an ApiError", async () => {
    mockFetch(async () =>
      jsonResponse(
        { error: { code: "missing_columns", message: "The file is missing required column(s): topic.", details: { missing: ["topic"] } } },
        422,
      ),
    );
    const error = await analyseCsv(csvFile(), {}).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      kind: "http",
      status: 422,
      code: "missing_columns",
      message: "The file is missing required column(s): topic.",
    });
  });

  it("reports a network failure", async () => {
    mockFetch(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(analyseCsv(csvFile(), {})).rejects.toMatchObject({ kind: "network" });
  });

  it("reports an unexpected non-JSON error body", async () => {
    mockFetch(async () => new Response("<html>Server error</html>", { status: 500 }));
    await expect(analyseCsv(csvFile(), {})).rejects.toMatchObject({
      kind: "unexpected",
      status: 500,
    });
  });

  it("reports a cancelled request", async () => {
    mockFetch(async () => {
      throw new DOMException("aborted", "AbortError");
    });
    await expect(analyseCsv(csvFile(), {})).rejects.toMatchObject({ kind: "aborted" });
  });
});

describe("error helpers", () => {
  it("parseErrorEnvelope rejects bodies without code and message", () => {
    expect(parseErrorEnvelope({ detail: "x" })).toBeNull();
    expect(parseErrorEnvelope({ error: { code: 1 } })).toBeNull();
    expect(parseErrorEnvelope({ error: { code: "a", message: "b" } })).toEqual({
      code: "a",
      message: "b",
      details: null,
    });
  });

  it("getValidationReport only accepts invalid_csv with a report-shaped details", () => {
    const report = {
      valid: false,
      summary: { total_rows: 2, valid_rows: 1, invalid_rows: 1, error_count: 1, error_counts: {}, errors_truncated: false },
      errors: [{ code: "negative_marks", message: "x", row: 2, column: "marks_obtained" }],
    };
    expect(getValidationReport(new ApiError({ kind: "http", code: "invalid_csv", message: "m", details: report }))).toEqual(report);
    expect(getValidationReport(new ApiError({ kind: "http", code: "invalid_csv", message: "m", details: null }))).toBeNull();
    expect(getValidationReport(new ApiError({ kind: "http", code: "other", message: "m", details: report }))).toBeNull();
  });

  it("getRequestValidationDetails reads the loc/message/type list", () => {
    const error = new ApiError({
      kind: "http",
      code: "validation_error",
      message: "m",
      details: [{ loc: ["query", "pass_mark_percent"], message: "too big", type: "less_than_equal" }, "junk"],
    });
    expect(getRequestValidationDetails(error)).toHaveLength(1);
  });
});
