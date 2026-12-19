import { formatNumber, formatPercent } from "./format";
import type { AnalysisResponse, DifficultyCounts } from "../types/api";

export interface DistributionDatum {
  band: string;
  students: number;
}

export interface TopicDatum {
  topic: string;
  /** Axis label; a trailing "*" flags low-sample topics (explained in the chart footnote). */
  label: string;
  successRate: number;
  sufficient: boolean;
}

export interface DifficultyDatum {
  key: keyof DifficultyCounts;
  label: string;
  count: number;
}

export function distributionData(result: AnalysisResponse): DistributionDatum[] {
  return result.anonymous_students.distribution.map((b) => ({ band: b.band, students: b.n_students }));
}

export function topicData(result: AnalysisResponse): TopicDatum[] {
  return result.topics.map((t) => ({
    topic: t.topic,
    label: t.sufficient ? t.topic : `${t.topic} *`,
    successRate: t.success_rate_percent,
    sufficient: t.sufficient,
  }));
}

export function difficultyData(counts: DifficultyCounts): DifficultyDatum[] {
  return [
    { key: "easy", label: "Easy", count: counts.easy },
    { key: "medium", label: "Medium", count: counts.medium },
    { key: "hard", label: "Hard", count: counts.hard },
    { key: "unclassified", label: "Not classified", count: counts.unclassified },
  ];
}

function plural(n: number, one: string, many: string): string {
  return `${formatNumber(n)} ${n === 1 ? one : many}`;
}

/** One-paragraph text alternative for the score distribution chart. */
export function describeDistribution(data: DistributionDatum[]): string {
  const total = data.reduce((sum, d) => sum + d.students, 0);
  if (data.length === 0 || total === 0) return "No students to show.";
  const parts = data.map((d) => `${plural(d.students, "student", "students")} in ${d.band}`);
  const most = Math.max(...data.map((d) => d.students));
  const largest = data.filter((d) => d.students === most).map((d) => d.band);
  const verdict =
    largest.length === data.length && data.length > 1
      ? "Every band has the same number of students."
      : largest.length === 1
        ? `The largest group is ${largest[0]}.`
        : `The largest groups, tied, are ${largest.join(" and ")}.`;
  return `${plural(total, "student", "students")} across ${plural(data.length, "score band", "score bands")}: ${parts.join("; ")}. ${verdict}`;
}

/** Text alternative for the topic performance chart. */
export function describeTopics(data: TopicDatum[], average: number | null): string {
  if (data.length === 0) return "No topics to show.";
  const reliable = data.filter((d) => d.sufficient);
  const avg = average === null ? "" : ` The overall average is ${formatPercent(average)}.`;
  if (reliable.length === 0) {
    return `${plural(data.length, "topic", "topics")}, all with too few responses to compare.${avg}`;
  }
  const best = reliable.reduce((a, d) => (d.successRate > a.successRate ? d : a));
  const worst = reliable.reduce((a, d) => (d.successRate < a.successRate ? d : a));
  const range =
    reliable.length === 1
      ? `${best.topic} scored ${formatPercent(best.successRate)}.`
      : `Strongest: ${best.topic} (${formatPercent(best.successRate)}). Weakest: ${worst.topic} (${formatPercent(worst.successRate)}).`;
  const skipped = data.length - reliable.length;
  const note = skipped > 0 ? ` ${plural(skipped, "topic has", "topics have")} too few responses to compare.` : "";
  return `Success rate for ${plural(data.length, "topic", "topics")}. ${range}${avg}${note}`;
}

/** Text alternative for the question difficulty chart. */
export function describeDifficulty(data: DifficultyDatum[]): string {
  const total = data.reduce((sum, d) => sum + d.count, 0);
  if (total === 0) return "No questions to show.";
  const parts = data.map((d) => `${formatNumber(d.count)} ${d.label.toLowerCase()}`);
  return `${plural(total, "question", "questions")}: ${parts.join(", ")}.`;
}
