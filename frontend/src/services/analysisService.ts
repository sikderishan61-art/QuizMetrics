import type { AnalysisOptions, AnalysisResponse } from "../types/api";
import { request } from "./apiClient";
import { ApiError } from "./apiError";

export const ANALYSIS_PATH = "/api/v1/analysis";

/** The multipart field name the backend expects. */
const FILE_FIELD = "file";

const OBJECT_KEYS = [
  "validation",
  "config",
  "data_quality",
  "overall",
  "students",
  "anonymous_students",
  "question_difficulty_counts",
] as const;
const ARRAY_KEYS = ["questions", "topics"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Cheap structural check that a 200 body is really an AnalysisResponse. It catches the case
 * where the request reached the wrong server (for example a mis-set VITE_API_BASE_URL that
 * returns some other JSON) before the dashboard tries to read fields that are not there.
 */
export function isAnalysisResponse(body: unknown): body is AnalysisResponse {
  if (!isRecord(body)) return false;
  if (!OBJECT_KEYS.every((key) => isRecord(body[key]))) return false;
  if (!ARRAY_KEYS.every((key) => Array.isArray(body[key]))) return false;
  const anonymous = body.anonymous_students as Record<string, unknown>;
  return Array.isArray(anonymous.table) && Array.isArray(anonymous.distribution);
}

/**
 * Upload a quiz-results CSV and get the analysis back.
 * Only options the caller set are sent, so the backend's own defaults apply to the rest.
 */
export function analyseCsv(
  file: File,
  options: AnalysisOptions = {},
  signal?: AbortSignal,
): Promise<AnalysisResponse> {
  const form = new FormData();
  form.append(FILE_FIELD, file, file.name);
  return request<unknown>(ANALYSIS_PATH, {
    method: "POST",
    query: { ...options },
    body: form,
    signal,
  }).then((body) => {
    if (!isAnalysisResponse(body)) {
      throw new ApiError({
        kind: "unexpected",
        message: "The server's response was not in the expected format. Check that the app is pointed at the QuizMetrics API.",
      });
    }
    return body;
  });
}
