import type { AnalysisOptions, MissingPolicy } from "../types/api";

export interface OptionsForm {
  passMark: string;
  missingPolicy: "" | MissingPolicy;
  easyThreshold: string;
  hardThreshold: string;
}

export const EMPTY_OPTIONS: OptionsForm = {
  passMark: "",
  missingPolicy: "",
  easyThreshold: "",
  hardThreshold: "",
};

export type OptionsErrors = Partial<Record<"passMark" | "easyThreshold" | "hardThreshold", string>>;

function parsePercent(raw: string): { value?: number; error?: string } {
  const text = raw.trim();
  if (text === "") return {};
  const value = Number(text);
  if (!Number.isFinite(value)) return { error: "Enter a number, for example 50." };
  if (value < 0 || value > 100) return { error: "Enter a value between 0 and 100." };
  return { value };
}

/**
 * Converts the form into query options and mirrors the backend's rules (each percentage
 * 0–100; hard threshold below easy threshold). Blank fields are left out so the backend
 * default applies. The server still has the final say.
 */
export function parseOptions(form: OptionsForm): { options: AnalysisOptions; errors: OptionsErrors } {
  const errors: OptionsErrors = {};
  const options: AnalysisOptions = {};

  const pass = parsePercent(form.passMark);
  if (pass.error) errors.passMark = pass.error;
  else if (pass.value !== undefined) options.pass_mark_percent = pass.value;

  const easy = parsePercent(form.easyThreshold);
  if (easy.error) errors.easyThreshold = easy.error;
  else if (easy.value !== undefined) options.easy_threshold_percent = easy.value;

  const hard = parsePercent(form.hardThreshold);
  if (hard.error) errors.hardThreshold = hard.error;
  else if (hard.value !== undefined) options.hard_threshold_percent = hard.value;

  if (
    options.easy_threshold_percent !== undefined &&
    options.hard_threshold_percent !== undefined &&
    options.hard_threshold_percent >= options.easy_threshold_percent
  ) {
    errors.hardThreshold = "The hard threshold must be lower than the easy threshold.";
  }

  if (form.missingPolicy) options.missing_policy = form.missingPolicy;
  return { options, errors };
}

export function hasErrors(errors: OptionsErrors): boolean {
  return Object.keys(errors).length > 0;
}
