import {
  ApiError,
  getErrorHint,
  getRequestValidationDetails,
  getValidationReport,
} from "../services/apiError";
import type { ValidationIssue } from "../types/api";
import { Alert } from "./Alert";
import { Button } from "./Button";
import { DataTable, type Column } from "./DataTable";

const ISSUE_COLUMNS: Column<ValidationIssue>[] = [
  { header: "Row", cell: (issue) => issue.row ?? "—", numeric: true },
  { header: "Column", cell: (issue) => issue.column ?? "—" },
  { header: "Problem", cell: (issue) => issue.message },
  { header: "Value", cell: (issue) => issue.value ?? "—" },
];

interface ErrorPanelProps {
  error: ApiError;
  onRetry?: () => void;
}

/** Turns any ApiError into a readable message, plus row-level detail for invalid CSVs. */
export function ErrorPanel({ error, onRetry }: ErrorPanelProps) {
  const report = getValidationReport(error);
  const fieldProblems = getRequestValidationDetails(error);
  const hint = getErrorHint(error);

  return (
    <Alert variant="error" title="The analysis could not be completed">
      <p>{error.message}</p>
      {hint && <p>{hint}</p>}

      {fieldProblems.length > 0 && (
        <ul>
          {fieldProblems.map((problem, index) => (
            <li key={index}>
              <strong>{problem.loc.slice(1).join(".") || "request"}:</strong> {problem.message}
            </li>
          ))}
        </ul>
      )}

      {report && (
        <div className="error-report">
          <p>
            {report.summary.error_count} problem(s) in {report.summary.invalid_rows} of{" "}
            {report.summary.total_rows} row(s).
            {report.summary.errors_truncated && " Only the first problems are listed."}
          </p>
          <DataTable
            caption="Problems found in the CSV file"
            columns={ISSUE_COLUMNS}
            rows={report.errors}
            getRowKey={(issue, index) => `${issue.row ?? "x"}-${issue.column ?? "x"}-${issue.code}-${index}`}
          />
        </div>
      )}

      {onRetry && error.kind !== "http" && (
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </Alert>
  );
}
