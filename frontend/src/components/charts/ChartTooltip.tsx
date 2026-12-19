import type { ReactNode } from "react";

interface TooltipPayloadItem {
  payload?: unknown;
}

interface ChartTooltipProps<T> {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  render: (datum: T) => ReactNode;
}

/** Shared tooltip shell using the page's surface and text tokens (works in light and dark). */
export function ChartTooltip<T>({ active, payload, render }: ChartTooltipProps<T>) {
  const datum = payload?.[0]?.payload as T | undefined;
  if (!active || datum === undefined) return null;
  return <div className="chart-tooltip">{render(datum)}</div>;
}
