import type { AnalysisResponse } from "../types/api";

/** A typed example of the 200 response. Values are test data, not backend output. */
export const analysisFixture: AnalysisResponse = {
  filename: "class-a.csv",
  validation: {
    total_rows: 12,
    valid_rows: 12,
    invalid_rows: 0,
    error_count: 0,
    error_counts: {},
    errors_truncated: false,
  },
  config: {
    pass_mark_percent: 50,
    missing_policy: "exclude",
    easy_threshold_percent: 80,
    hard_threshold_percent: 40,
    min_students: 3,
    min_responses_per_question: 3,
    min_responses_per_topic: 3,
  },
  data_quality: {
    missing_policy: "exclude",
    n_input_rows: 12,
    n_students_in_input: 4,
    n_questions_in_input: 3,
    n_rows_missing_marks: 0,
    n_absent_pairs: 0,
    n_imputed_rows: 0,
    n_rows_dropped: 0,
  },
  overall: {
    percentage: 56.25,
    total_marks_obtained: 36,
    total_max_marks: 64,
    n_responses: 12,
    n_students: 4,
    n_questions: 3,
  },
  students: {
    n_students: 4,
    sufficient: true,
    min_students: 3,
    median_percentage: 56.3,
    pass_mark_percent: 50,
    n_passed: 2,
    pass_rate_percent: 50,
    highest_percentage: 100,
    lowest_percentage: 12.5,
    n_tied_highest: 1,
    n_tied_lowest: 1,
    note: null,
  },
  anonymous_students: {
    n_students: 4,
    sufficient: true,
    note: null,
    table: [
      { label: "S01", rank: 1, percentage: 100, marks_obtained: 16, max_marks: 16, n_responses: 3, passed: true },
      { label: "S02", rank: 2, percentage: 75, marks_obtained: 12, max_marks: 16, n_responses: 3, passed: true },
      { label: "S03", rank: 3, percentage: 37.5, marks_obtained: 6, max_marks: 16, n_responses: 3, passed: false },
      { label: "S04", rank: 4, percentage: 12.5, marks_obtained: 2, max_marks: 16, n_responses: 3, passed: false },
    ],
    distribution: [
      { band: "0–49%", n_students: 2 },
      { band: "50–100%", n_students: 2 },
    ],
  },
  questions: [
    {
      question_id: "Q1",
      topic: "Algebra",
      n_responses: 4,
      n_imputed: 0,
      total_marks_obtained: 25,
      total_max_marks: 40,
      success_rate_percent: 62.5,
      full_marks_rate_percent: 25,
      max_marks_varies: false,
      sufficient: true,
      difficulty: "medium",
    },
    {
      question_id: "Q2",
      topic: "Geometry",
      n_responses: 2,
      n_imputed: 0,
      total_marks_obtained: 1,
      total_max_marks: 4,
      success_rate_percent: 25,
      full_marks_rate_percent: 0,
      max_marks_varies: false,
      sufficient: false,
      difficulty: null,
    },
  ],
  question_difficulty_counts: { easy: 0, medium: 1, hard: 0, unclassified: 1 },
  topics: [
    {
      topic: "Algebra",
      n_responses: 4,
      n_imputed: 0,
      n_students: 4,
      n_questions: 1,
      total_marks_obtained: 25,
      total_max_marks: 40,
      success_rate_percent: 62.5,
      sufficient: true,
    },
  ],
};

export function csvFile(name = "results.csv"): File {
  return new File(["student_id,question_id,topic,marks_obtained,max_marks\nA,Q1,Algebra,1,2\n"], name, {
    type: "text/csv",
  });
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** Several topics, so weak-topic logic has something to compare. Test data, not backend output. */
export const multiTopicFixture: AnalysisResponse = {
  ...analysisFixture,
  overall: { ...analysisFixture.overall, percentage: 60, n_questions: 5 },
  questions: [
    { ...analysisFixture.questions[0], question_id: "Q1", topic: "Algebra", success_rate_percent: 85, difficulty: "easy" },
    { ...analysisFixture.questions[0], question_id: "Q2", topic: "Geometry", success_rate_percent: 30, difficulty: "hard" },
    { ...analysisFixture.questions[0], question_id: "Q3", topic: "Geometry", success_rate_percent: 20, difficulty: "hard" },
    { ...analysisFixture.questions[0], question_id: "Q4", topic: "Statistics", success_rate_percent: 50, difficulty: "medium" },
    { ...analysisFixture.questions[0], question_id: "Q5", topic: "Calculus", success_rate_percent: 10, difficulty: null, sufficient: false },
  ],
  question_difficulty_counts: { easy: 1, medium: 1, hard: 2, unclassified: 1 },
  topics: [
    { ...analysisFixture.topics[0], topic: "Algebra", n_questions: 1, success_rate_percent: 85, sufficient: true },
    { ...analysisFixture.topics[0], topic: "Geometry", n_questions: 2, success_rate_percent: 25, sufficient: true },
    { ...analysisFixture.topics[0], topic: "Statistics", n_questions: 1, success_rate_percent: 50, sufficient: true },
    { ...analysisFixture.topics[0], topic: "Calculus", n_questions: 1, success_rate_percent: 10, sufficient: false },
  ],
};
