import { useId, type ReactNode } from "react";
import { DataTable, type Column } from "../DataTable";

interface ChartFigureProps<T> {
  /** Short name of the chart; used as the accessible name of the figure. */
  title: string;
  /** Plain-language description of what the chart shows. Always visible. */
  summary: string;
  /** The Recharts chart. It is hidden from assistive technology; the summary and table replace it. */
  children: ReactNode;
  /** Visible note under the graphic, e.g. what a marker means. */
  footnote?: string;
  /** Data behind the chart, shown as a real table on request. */
  tableCaption: string;
  columns: Column<T>[];
  rows: T[];
  getRowKey: (row: T, index: number) => string | number;
}

/**
 * Wraps a chart with its text alternatives: a visible summary sentence and a data table.
 * The SVG itself is aria-hidden, so screen-reader users get the summary and the table
 * (the same numbers) instead of an unlabelled graphic. Nothing is conveyed by colour alone.
 */
export function ChartFigure<T>({
  title,
  summary,
  children,
  footnote,
  tableCaption,
  columns,
  rows,
  getRowKey,
}: ChartFigureProps<T>) {
  const summaryId = useId();
  return (
    <figure className="chart" aria-label={title} aria-describedby={summaryId}>
      <p id={summaryId} className="chart__summary">
        {summary}
      </p>
      <div className="chart__plot" aria-hidden="true">
        {children}
      </div>
      {footnote && <p className="chart__footnote">{footnote}</p>}
      <details className="chart__data">
        <summary>View data as a table</summary>
        <DataTable caption={tableCaption} columns={columns} rows={rows} getRowKey={getRowKey} />
      </details>
    </figure>
  );
}
