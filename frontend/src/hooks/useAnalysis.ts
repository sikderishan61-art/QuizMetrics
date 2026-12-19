import { useCallback, useEffect, useRef, useState } from "react";
import { analyseCsv } from "../services/analysisService";
import { ApiError } from "../services/apiError";
import type { AnalysisOptions, AnalysisResponse } from "../types/api";

export type AnalysisState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: AnalysisResponse }
  | { status: "error"; error: ApiError };

/** Runs one analysis at a time; starting a new one cancels the previous request. */
export function useAnalysis() {
  const [state, setState] = useState<AnalysisState>({ status: "idle" });
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const run = useCallback(async (file: File, options: AnalysisOptions) => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setState({ status: "loading" });
    try {
      const data = await analyseCsv(file, options, current.signal);
      if (!current.signal.aborted) setState({ status: "success", data });
      return data;
    } catch (cause) {
      if (current.signal.aborted) return null;
      const error =
        cause instanceof ApiError
          ? cause
          : new ApiError({ kind: "unexpected", message: "Something went wrong." });
      setState({ status: "error", error });
      return null;
    }
  }, []);

  const reset = useCallback(() => {
    controller.current?.abort();
    setState({ status: "idle" });
  }, []);

  return { state, run, reset };
}
