import { useId, type ChangeEvent } from "react";
import { formatBytes } from "../lib/format";

interface FileFieldProps {
  label: string;
  hint: string;
  accept: string;
  file: File | null;
  error?: string | null;
  disabled?: boolean;
  onChange: (file: File | null) => void;
}

export function FileField({ label, hint, accept, file, error, disabled, onChange }: FileFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  function handle(event: ChangeEvent<HTMLInputElement>) {
    onChange(event.target.files?.[0] ?? null);
  }

  return (
    <div className="field">
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      <p id={hintId} className="field__hint">
        {hint}
      </p>
      <input
        id={id}
        className="file-input"
        type="file"
        accept={accept}
        disabled={disabled}
        onChange={handle}
        aria-describedby={error ? `${hintId} ${errorId}` : hintId}
        aria-invalid={error ? true : undefined}
      />
      {file && !error && (
        <p className="field__selected">
          Selected: <strong>{file.name}</strong> ({formatBytes(file.size)})
        </p>
      )}
      {error && (
        <p id={errorId} className="field__error">
          {error}
        </p>
      )}
    </div>
  );
}
