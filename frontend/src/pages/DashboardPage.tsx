import { Alert } from "../components/Alert";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { DataTable, type Column } from "../components/DataTable";
import { DifficultyBadge } from "../components/DifficultyBadge";
import { EmptyState } from "../components/EmptyState";
import { ErrorPanel } from "../components/ErrorPanel";
import { LoadingState } from "../components/LoadingState";
import { WeakTopicInsights } from "../components/WeakTopicInsights";
import { DifficultyChart } from "../components/charts/DifficultyChart";
import { ScoreDistributionChart } from "../components/charts/ScoreDistributionChart";
import { TopicPerformanceChart } from "../components/charts/TopicPerformanceChart";
import type { AnalysisState } from "../hooks/useAnalysis";
import { deriveInsights } from "../lib/insights";
import { StatCard, StatGrid } from "../components/StatCard";
import { formatNumber, formatPercent, formatSetting } from "../lib/format";
import type { AnalysisResponse, AnonymousStudent, Question, Topic } from "../types/api";

const STUDENT_COLUMNS: Column<AnonymousStudent>[] = [
  { header: "Student", cell: (s) => s.label },
  { header: "Rank", cell: (s) => s.rank, numeric: true },
  { header: "Score", cell: (s) => formatPercent(s.percentage), numeric: true },
  { header: "Marks", cell: (s) => `${formatNumber(s.marks_obtained)} / ${formatNumber(s.max_marks)}`, numeric: true },
  { header: "Answers", cell: (s) => formatNumber(s.n_responses), numeric: true },
  { header: "Result", cell: (s) => (s.passed ? "Passed" : "Did not pass") },
];

const QUESTION_COLUMNS: Column<Question>[] = [
  { header: "Question", cell: (q) => q.question_id },
  { header: "Topic", cell: (q) => q.topic },
  { header: "Responses", cell: (q) => formatNumber(q.n_responses), numeric: true },
  { header: "Success rate", cell: (q) => formatPercent(q.success_rate_percent), numeric: true },
  { header: "Full marks", cell: (q) => formatPercent(q.full_marks_rate_percent), numeric: true },
  { header: "Difficulty", cell: (q) => <DifficultyBadge difficulty={q.difficulty} /> },
];

const TOPIC_COLUMNS: Column<Topic>[] = [
  { header: "Topic", cell: (t) => t.topic },
  { header: "Students", cell: (t) => formatNumber(t.n_students), numeric: true },
  { header: "Questions", cell: (t) => formatNumber(t.n_questions), numeric: true },
  { header: "Responses", cell: (t) => formatNumber(t.n_responses), numeric: true },
  { header: "Success rate", cell: (t) => formatPercent(t.success_rate_percent), numeric: true },
  {
    header: "Sample size",
    cell: (t) => (t.sufficient ? "Sufficient" : "Too few responses"),
  },
];

interface DashboardPageProps {
  /** Loading, error, empty and success are all rendered here, so callers just pass the request state. */
  state: AnalysisState;
  onUploadAnother: () => void;
  onRetry?: () => void;
}

/** A result with nothing to chart: the request worked, but the file held no usable responses. */
export function isEmptyResult(result: AnalysisResponse): boolean {
  return result.overall.n_responses === 0 || (result.questions.length === 0 && result.topics.length === 0);
}

export function DashboardPage({ state, onUploadAnother, onRetry }: DashboardPageProps) {
  if (state.status === "loading") {
    return (
      <div className="stack">
        <h1>Results</h1>
        <LoadingState label="Loading results…" />
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="stack">
        <h1>Results</h1>
        <ErrorPanel error={state.error} onRetry={onRetry} />
        <div className="actions">
          <Button variant="secondary" onClick={onUploadAnother}>
            Upload another file
          </Button>
        </div>
      </div>
    );
  }
  if (state.status === "idle") {
    return (
      <div className="stack">
        <h1>Results</h1>
        <EmptyState
          title="No results yet"
          action={<Button onClick={onUploadAnother}>Upload quiz results</Button>}
        >
          <p>Upload a quiz-results CSV to see the dashboard.</p>
        </EmptyState>
      </div>
    );
  }
  return <DashboardContent result={state.data} onUploadAnother={onUploadAnother} />;
}

function DashboardContent({ result, onUploadAnother }: { result: AnalysisResponse; onUploadAnother: () => void }) {
  const { overall, students, anonymous_students, config, data_quality, validation } = result;

  const header = (
    <div className="page-head">
      <div>
        <h1>Results{result.filename ? `: ${result.filename}` : ""}</h1>
        <p className="lead">
          {formatNumber(overall.n_students)} students, {formatNumber(overall.n_questions)} questions,{" "}
          {formatNumber(overall.n_responses)} responses.
        </p>
      </div>
      <Button variant="secondary" onClick={onUploadAnother}>
        Upload another file
      </Button>
    </div>
  );

  if (isEmptyResult(result)) {
    return (
      <div className="stack">
        {header}
        <EmptyState
          title="There is nothing to chart"
          action={<Button onClick={onUploadAnother}>Upload another file</Button>}
        >
          <p>The file was read, but it contained no responses to analyse.</p>
        </EmptyState>
      </div>
    );
  }

  const insights = deriveInsights(result);

  return (
    <div className="stack">
      {header}

      <Card title="Key metrics">
        <StatGrid label="Key metrics">
          <StatCard
            label="Average score"
            value={formatPercent(overall.percentage)}
            hint={`${formatNumber(overall.total_marks_obtained)} of ${formatNumber(overall.total_max_marks)} marks`}
          />
          <StatCard
            label="Pass rate"
            value={formatPercent(students.pass_rate_percent)}
            hint={`${formatNumber(students.n_passed)} of ${formatNumber(students.n_students)} passed (pass mark ${formatSetting(students.pass_mark_percent)})`}
          />
          <StatCard label="Students" value={formatNumber(overall.n_students)} />
          <StatCard label="Questions" value={formatNumber(overall.n_questions)} />
        </StatGrid>
        <StatGrid label="Score spread">
          <StatCard label="Median student score" value={formatPercent(students.median_percentage)} />
          <StatCard
            label="Highest score"
            value={formatPercent(students.highest_percentage)}
            hint={students.n_tied_highest > 1 ? `${students.n_tied_highest} students tied` : undefined}
          />
          <StatCard
            label="Lowest score"
            value={formatPercent(students.lowest_percentage)}
            hint={students.n_tied_lowest > 1 ? `${students.n_tied_lowest} students tied` : undefined}
          />
        </StatGrid>
        {students.note && <Alert variant="info">{students.note}</Alert>}
      </Card>

      <Card
        title="Weak-topic insights"
        description="Topics with enough responses whose success rate is below the overall average."
      >
        <WeakTopicInsights insights={insights} />
      </Card>

      <div className="grid-charts">
        <Card title="Score distribution" description="Number of students in each score band.">
          {anonymous_students.sufficient ? (
            <ScoreDistributionChart result={result} />
          ) : (
            <Alert variant="info">
              {anonymous_students.note ??
                `At least ${students.min_students} students are needed to show individual results.`}
            </Alert>
          )}
        </Card>
        <Card title="Question difficulty" description="How many questions fall into each difficulty band.">
          <DifficultyChart result={result} />
        </Card>
      </div>

      <Card title="Topic performance" description="Success rate for each topic; the dashed line is the overall average.">
        {result.topics.length > 0 ? (
          <TopicPerformanceChart result={result} />
        ) : (
          <p className="muted">No topics were analysed.</p>
        )}
      </Card>

      {anonymous_students.sufficient && (
        <Card title="Students" description="Labels are anonymous and unrelated to student IDs.">
          <DataTable
            caption="Student results, ranked"
            columns={STUDENT_COLUMNS}
            rows={anonymous_students.table}
            getRowKey={(s) => s.label}
          />
        </Card>
      )}

      <Card title="Questions">
        <DataTable
          caption="Results for each question"
          columns={QUESTION_COLUMNS}
          rows={result.questions}
          getRowKey={(q) => q.question_id}
          emptyMessage="No questions were analysed."
        />
      </Card>

      <Card title="Topics">
        <DataTable
          caption="Results for each topic"
          columns={TOPIC_COLUMNS}
          rows={result.topics}
          getRowKey={(t) => t.topic}
          emptyMessage="No topics were analysed."
        />
      </Card>

      <Card title="About this analysis">
        <dl className="facts">
          <div>
            <dt>Rows read</dt>
            <dd>
              {formatNumber(validation.total_rows)} ({formatNumber(validation.valid_rows)} valid)
            </dd>
          </div>
          <div>
            <dt>Missing answers</dt>
            <dd>
              {config.missing_policy === "zero" ? "Counted as zero marks" : "Ignored"}
              {" — "}
              {formatNumber(data_quality.n_absent_pairs)} missing pair(s),{" "}
              {formatNumber(data_quality.n_imputed_rows)} filled in,{" "}
              {formatNumber(data_quality.n_rows_dropped)} dropped
            </dd>
          </div>
          <div>
            <dt>Difficulty thresholds</dt>
            <dd>
              Easy at {formatSetting(config.easy_threshold_percent)} or above; hard below{" "}
              {formatSetting(config.hard_threshold_percent)}
            </dd>
          </div>
          <div>
            <dt>Minimum sample sizes</dt>
            <dd>
              {formatNumber(config.min_students)} students,{" "}
              {formatNumber(config.min_responses_per_question)} responses per question,{" "}
              {formatNumber(config.min_responses_per_topic)} per topic
            </dd>
          </div>
        </dl>
      </Card>
    </div>
  );
}
