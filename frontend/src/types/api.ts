/**
 * Types for POST /api/v1/analysis.
 *
 * Mirrors backend/app/schemas/analysis.py. Do not add fields here that the backend
 * does not return. Where a field's exact shape is not visible in the Phase 5 files it is
 * marked "inferred" and kept deliberately loose.
 */

export type MissingPolicy = "exclude" | "zero";
export type Difficulty = "easy" | "medium" | "hard";

/** Query parameters accepted by the endpoint (AnalysisQuery). All are optional. */
export interface AnalysisOptions {
  pass_mark_percent?: number;
  missing_policy?: MissingPolicy;
  easy_threshold_percent?: number;
  hard_threshold_percent?: number;
  min_students?: number;
  min_responses_per_question?: number;
  min_responses_per_topic?: number;
}

/** ValidationSummary, as built in services/csv_validation.py. */
export interface ValidationSummary {
  total_rows: number;
  valid_rows: number;
  invalid_rows: number;
  error_count: number;
  error_counts: Record<string, number>;
  errors_truncated: boolean;
}

export interface AnalysisConfig {
  pass_mark_percent: number;
  missing_policy: MissingPolicy;
  easy_threshold_percent: number;
  hard_threshold_percent: number;
  min_students: number;
  min_responses_per_question: number;
  min_responses_per_topic: number;
}

export interface DataQuality {
  missing_policy: MissingPolicy;
  n_input_rows: number;
  n_students_in_input: number;
  n_questions_in_input: number;
  n_rows_missing_marks: number;
  n_absent_pairs: number;
  n_imputed_rows: number;
  n_rows_dropped: number;
}

export interface Overall {
  percentage: number | null;
  total_marks_obtained: number;
  total_max_marks: number;
  n_responses: number;
  n_students: number;
  n_questions: number;
}

export interface StudentStats {
  n_students: number;
  sufficient: boolean;
  min_students: number;
  median_percentage: number | null;
  pass_mark_percent: number;
  n_passed: number;
  pass_rate_percent: number | null;
  highest_percentage: number | null;
  lowest_percentage: number | null;
  n_tied_highest: number;
  n_tied_lowest: number;
  note: string | null;
}

export interface AnonymousStudent {
  label: string;
  rank: number;
  percentage: number;
  marks_obtained: number;
  max_marks: number;
  n_responses: number;
  passed: boolean;
}

export interface ScoreBand {
  band: string;
  n_students: number;
}

export interface AnonymousStudents {
  n_students: number;
  sufficient: boolean;
  note: string | null;
  table: AnonymousStudent[];
  distribution: ScoreBand[];
}

export interface Question {
  question_id: string;
  topic: string;
  n_responses: number;
  n_imputed: number;
  total_marks_obtained: number;
  total_max_marks: number;
  success_rate_percent: number;
  full_marks_rate_percent: number;
  max_marks_varies: boolean;
  sufficient: boolean;
  /** null when the question has too few responses to classify. */
  difficulty: Difficulty | null;
}

export interface DifficultyCounts {
  easy: number;
  medium: number;
  hard: number;
  unclassified: number;
}

export interface Topic {
  topic: string;
  n_responses: number;
  n_imputed: number;
  n_students: number;
  n_questions: number;
  total_marks_obtained: number;
  total_max_marks: number;
  success_rate_percent: number;
  sufficient: boolean;
}

/** 200 response of POST /api/v1/analysis (AnalysisResponse). */
export interface AnalysisResponse {
  filename: string | null;
  validation: ValidationSummary;
  config: AnalysisConfig;
  data_quality: DataQuality;
  overall: Overall;
  students: StudentStats;
  anonymous_students: AnonymousStudents;
  questions: Question[];
  question_difficulty_counts: DifficultyCounts;
  topics: Topic[];
}

/**
 * One row-level CSV problem (ValidationIssue).
 * Field set taken from how csv_validation.py builds it; `row`, `column`, `value` and
 * `related_row` are optional/nullable because not every issue has them (inferred).
 */
export interface ValidationIssue {
  code: string;
  message: string;
  row?: number | null;
  column?: string | null;
  value?: string | null;
  related_row?: number | null;
}

/** `details` of an `invalid_csv` error: the full validation report. */
export interface ValidationReport {
  filename?: string | null;
  valid: boolean;
  summary: ValidationSummary;
  errors: ValidationIssue[];
}

/** One entry of `details` for a `validation_error` (FastAPI request validation). */
export interface RequestValidationDetail {
  loc: Array<string | number>;
  message: string;
  type: string;
}

/** Shared error envelope: { error: { code, message, details } }. */
export interface ApiErrorBody {
  code: string;
  message: string;
  details: unknown;
}

export interface ApiErrorResponse {
  error: ApiErrorBody;
}
