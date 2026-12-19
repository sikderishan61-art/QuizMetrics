import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { ErrorPanel } from "../components/ErrorPanel";
import { FileField } from "../components/FileField";
import { LoadingState } from "../components/LoadingState";
import { NumberField } from "../components/NumberField";
import { useAnalysis } from "../hooks/useAnalysis";
import {
  EMPTY_OPTIONS,
  hasErrors,
  parseOptions,
  type OptionsErrors,
  type OptionsForm,
} from "../lib/options";
import type { AnalysisResponse, MissingPolicy } from "../types/api";

interface UploadPageProps {
  onAnalysed: (result: AnalysisResponse) => void;
}

const REQUIRED_COLUMNS = ["student_id", "question_id", "topic", "marks_obtained", "max_marks"];

export function UploadPage({ onAnalysed }: UploadPageProps) {
  const { state, run } = useAnalysis();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [form, setForm] = useState<OptionsForm>(EMPTY_OPTIONS);
  const [optionErrors, setOptionErrors] = useState<OptionsErrors>({});
  const lastSubmit = useRef<(() => void) | null>(null);
  const policyId = useId();
  const policyHintId = `${policyId}-hint`;

  const loading = state.status === "loading";

  function chooseFile(next: File | null) {
    setFile(next);
    if (next && !next.name.toLowerCase().endsWith(".csv")) {
      setFileError("Only .csv files can be uploaded.");
    } else {
      setFileError(null);
    }
  }

  function submit() {
    if (!file) {
      setFileError("Choose a CSV file to upload.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setFileError("Only .csv files can be uploaded.");
      return;
    }
    const { options, errors } = parseOptions(form);
    setOptionErrors(errors);
    if (hasErrors(errors)) return;

    const start = () => {
      void run(file, options).then((result) => {
        if (result) onAnalysed(result);
      });
    };
    lastSubmit.current = start;
    start();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit();
  }

  return (
    <div className="stack">
      <div>
        <h1>Upload quiz results</h1>
        <p className="lead">
          Upload a CSV file with one row per student and question. You will get overall
          performance, student statistics, question difficulty and topic results.
        </p>
      </div>

      <Card title="Required columns" headingLevel={2}>
        <p>The first row must name these columns:</p>
        <ul className="chips">
          {REQUIRED_COLUMNS.map((column) => (
            <li key={column}>
              <code>{column}</code>
            </li>
          ))}
        </ul>
      </Card>

      <form onSubmit={handleSubmit} noValidate aria-describedby={undefined} className="stack">
        <Card title="Your file">
          <FileField
            label="Quiz results (.csv)"
            hint="UTF-8 CSV. The server rejects files over its size limit and tells you if that happens."
            accept=".csv,text/csv"
            file={file}
            error={fileError}
            disabled={loading}
            onChange={chooseFile}
          />
        </Card>

        <Card
          title="Analysis settings"
          description="Optional. Leave a field empty to use the server default."
        >
          <div className="grid-2">
            <NumberField
              label="Pass mark (%)"
              hint="A student passes at or above this overall percentage."
              value={form.passMark}
              error={optionErrors.passMark}
              disabled={loading}
              onChange={(passMark) => setForm({ ...form, passMark })}
            />
            <div className="field">
              <label htmlFor={policyId} className="field__label">
                Missing answers
              </label>
              <p id={policyHintId} className="field__hint">
                How to treat a student/question pair that has no row.
              </p>
              <select
                id={policyId}
                className="input"
                value={form.missingPolicy}
                disabled={loading}
                aria-describedby={policyHintId}
                onChange={(event) =>
                  setForm({ ...form, missingPolicy: event.target.value as "" | MissingPolicy })
                }
              >
                <option value="">Server default</option>
                <option value="exclude">Ignore them</option>
                <option value="zero">Count them as zero marks</option>
              </select>
            </div>
            <NumberField
              label="Easy question threshold (%)"
              hint="Questions with a success rate at or above this are easy."
              value={form.easyThreshold}
              error={optionErrors.easyThreshold}
              disabled={loading}
              onChange={(easyThreshold) => setForm({ ...form, easyThreshold })}
            />
            <NumberField
              label="Hard question threshold (%)"
              hint="Questions with a success rate below this are hard."
              value={form.hardThreshold}
              error={optionErrors.hardThreshold}
              disabled={loading}
              onChange={(hardThreshold) => setForm({ ...form, hardThreshold })}
            />
          </div>
        </Card>

        <div className="actions">
          <Button type="submit" loading={loading}>
            {loading ? "Analysing…" : "Analyse results"}
          </Button>
        </div>
      </form>

      {loading && <LoadingState label="Analysing your file…" />}
      {state.status === "error" && (
        <ErrorPanel error={state.error} onRetry={() => lastSubmit.current?.()} />
      )}
    </div>
  );
}
