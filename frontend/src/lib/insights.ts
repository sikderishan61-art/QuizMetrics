import type { AnalysisResponse, Question } from "../types/api";

export interface WeakTopic {
  topic: string;
  successRate: number;
  /** Percentage points below the overall average (always positive). */
  gap: number;
  /** True when the topic is also under the "hard" threshold used for questions. */
  needsAttention: boolean;
  nQuestions: number;
  nHardQuestions: number;
  nResponses: number;
}

export interface Insights {
  /** Overall weighted average, or null when the API could not compute one. */
  average: number | null;
  weakTopics: WeakTopic[];
  /** Topics left out of the comparison because the API flagged them as having too few responses. */
  lowSampleTopics: string[];
  hardestQuestions: Question[];
  /** Number of topics that had enough responses to be compared. */
  comparableTopics: number;
}

const MAX_WEAK_TOPICS = 3;
const MAX_HARD_QUESTIONS = 5;

/**
 * Derives weak-topic insights from the API response only. A topic is "weak" when the API
 * marked it `sufficient` and its success rate is below the overall average. Nothing here
 * invents data: every number is a field of the response or a difference of two of them.
 */
export function deriveInsights(result: AnalysisResponse): Insights {
  const average = result.overall.percentage;
  const sufficient = result.topics.filter((t) => t.sufficient);
  const hard = result.questions.filter((q) => q.difficulty === "hard");

  const weakTopics: WeakTopic[] =
    average === null
      ? []
      : sufficient
          .filter((t) => t.success_rate_percent < average)
          .sort((a, b) => a.success_rate_percent - b.success_rate_percent || a.topic.localeCompare(b.topic))
          .slice(0, MAX_WEAK_TOPICS)
          .map((t) => ({
            topic: t.topic,
            successRate: t.success_rate_percent,
            gap: average - t.success_rate_percent,
            needsAttention: t.success_rate_percent < result.config.hard_threshold_percent,
            nQuestions: t.n_questions,
            nHardQuestions: hard.filter((q) => q.topic === t.topic).length,
            nResponses: t.n_responses,
          }));

  return {
    average,
    weakTopics,
    lowSampleTopics: result.topics.filter((t) => !t.sufficient).map((t) => t.topic),
    hardestQuestions: [...hard]
      .sort((a, b) => a.success_rate_percent - b.success_rate_percent || a.question_id.localeCompare(b.question_id))
      .slice(0, MAX_HARD_QUESTIONS),
    comparableTopics: sufficient.length,
  };
}

/** "35 points", "1 point", "1.5 points", or "less than 0.1 points" for a gap too small to show. */
export function describeGap(gap: number): string {
  if (gap < 0.05) return "less than 0.1 points";
  const rounded = Number(gap.toFixed(1));
  const text = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(rounded);
  return `${text} ${rounded === 1 ? "point" : "points"}`;
}
