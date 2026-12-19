import { formatNumber, formatPercent } from "../lib/format";
import { describeGap, type Insights } from "../lib/insights";
import { Alert } from "./Alert";

/** Plain-language findings derived from the API's topic and question results. */
export function WeakTopicInsights({ insights }: { insights: Insights }) {
  const { weakTopics, lowSampleTopics, hardestQuestions, comparableTopics, average } = insights;

  return (
    <div className="insights">
      {comparableTopics === 0 || average === null ? (
        <Alert variant="info">
          No topic has enough responses to compare, so weak topics cannot be identified yet.
        </Alert>
      ) : weakTopics.length === 0 ? (
        <Alert variant="info">
          No topic is below the overall average of {formatPercent(average)}. Nothing stands out as weak.
        </Alert>
      ) : (
        <ol className="insight-list" aria-label="Weakest topics, lowest first">
          {weakTopics.map((t) => (
            <li key={t.topic} className="insight">
              <div className="insight__head">
                <strong className="insight__topic">{t.topic}</strong>
                {t.needsAttention && <span className="badge badge--hard">Needs attention</span>}
              </div>
              <p className="insight__text">
                Success rate {formatPercent(t.successRate)}, {describeGap(t.gap)} below the overall average of{" "}
                {formatPercent(average)}.{" "}
                {t.nHardQuestions > 0
                  ? `${formatNumber(t.nHardQuestions)} of its ${formatNumber(t.nQuestions)} ${t.nQuestions === 1 ? "question is" : "questions are"} classed as hard.`
                  : `None of its ${formatNumber(t.nQuestions)} ${t.nQuestions === 1 ? "question is" : "questions are"} classed as hard.`}
              </p>
            </li>
          ))}
        </ol>
      )}

      {hardestQuestions.length > 0 && (
        <div>
          <h3 className="insights__subtitle">Hardest questions</h3>
          <ul className="plain-list">
            {hardestQuestions.map((q) => (
              <li key={q.question_id}>
                <strong>{q.question_id}</strong> ({q.topic}) — {formatPercent(q.success_rate_percent)} success rate
              </li>
            ))}
          </ul>
        </div>
      )}

      {lowSampleTopics.length > 0 && (
        <p className="muted">
          Not compared (too few responses): {lowSampleTopics.join(", ")}.
        </p>
      )}
    </div>
  );
}
