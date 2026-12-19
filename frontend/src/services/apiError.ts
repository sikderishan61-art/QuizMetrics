import type { ApiErrorResponse, RequestValidationDetail, ValidationReport } from "../types/api";

/**
 * - "http": the backend answered with an error status (usually the shared error envelope).
 * - "network": the request never got an answer (offline, server down, CORS, DNS).
 * - "unexpected": the backend answered, but not with a body this client understands.
 * - "timeout": no answer arrived within the time limit.
 * - "aborted": the caller cancelled the request.
 */
export type ApiErrorKind = "http" | "network" | "unexpected" | "timeout" | "aborted";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  readonly code: string;
  readonly details: unknown;

  constructor(init: {
    kind: ApiErrorKind;
    message: string;
    status?: number | null;
    code?: string;
    details?: unknown;
  }) {
    super(init.message);
    this.name = "ApiError";
    this.kind = init.kind;
    this.status = init.status ?? null;
    this.code = init.code ?? init.kind;
    this.details = init.details ?? null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Narrow an unknown JSON body to the backend's error envelope. */
export function parseErrorEnvelope(body: unknown): ApiErrorResponse["error"] | null {
  if (!isRecord(body) || !isRecord(body.error)) return null;
  const { code, message, details } = body.error;
  if (typeof code !== "string" || typeof message !== "string") return null;
  return { code, message, details: details ?? null };
}

/** The row/column report carried by an `invalid_csv` error, or null for other errors. */
export function getValidationReport(error: ApiError): ValidationReport | null {
  if (error.code !== "invalid_csv" || !isRecord(error.details)) return null;
  const { summary, errors } = error.details;
  if (!isRecord(summary) || !Array.isArray(errors)) return null;
  return error.details as unknown as ValidationReport;
}

/** The per-field list carried by a `validation_error` (invalid request parameters). */
export function getRequestValidationDetails(error: ApiError): RequestValidationDetail[] {
  if (error.code !== "validation_error" || !Array.isArray(error.details)) return [];
  return error.details.filter(
    (item): item is RequestValidationDetail =>
      isRecord(item) && Array.isArray(item.loc) && typeof item.message === "string",
  );
}

/** Extra guidance for a few well-known failures; the backend message is always shown too. */
export function getErrorHint(error: ApiError): string | null {
  if (error.kind === "network") {
    return "Check your connection and that the QuizMetrics server is running, then try again.";
  }
  if (error.kind === "timeout") {
    return "The server may be busy or the file very large. Try again, or use a smaller file.";
  }
  switch (error.code) {
    case "invalid_encoding":
      return "In your spreadsheet app, save the file as “CSV UTF-8” and upload it again.";
    case "missing_columns":
      return "The file needs the columns student_id, question_id, topic, marks_obtained and max_marks.";
    case "file_too_large":
    case "too_many_rows":
      return "Split the results into smaller files, or remove rows you do not need.";
    default:
      return null;
  }
}
