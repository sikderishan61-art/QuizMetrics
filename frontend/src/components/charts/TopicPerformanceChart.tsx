import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { describeTopics, topicData, type TopicDatum } from "../../lib/chartData";
import { formatPercent } from "../../lib/format";
import type { AnalysisResponse } from "../../types/api";
import { ChartFigure } from "./ChartFigure";
import { ChartTooltip } from "./ChartTooltip";

const ROW_HEIGHT = 34;
/** Value labels on every bar get noisy; past this many topics only the tooltip and table carry values. */
const MAX_LABELLED = 12;
/** Below this container width the plot would be too small with the full-size label column. */
const NARROW_WIDTH = 480;

const SIZES = {
  wide: { labelWidth: 170, maxChars: 22, ticks: [0, 25, 50, 75, 100] },
  narrow: { labelWidth: 104, maxChars: 12, ticks: [0, 50, 100] },
} as const;

const COLUMNS = [
  { header: "Topic", cell: (d: TopicDatum) => d.topic },
  { header: "Success rate", cell: (d: TopicDatum) => formatPercent(d.successRate), numeric: true },
  { header: "Sample size", cell: (d: TopicDatum) => (d.sufficient ? "Sufficient" : "Too few responses") },
];

export function truncateLabel(label: string, maxChars: number): string {
  return label.length <= maxChars ? label : `${label.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

interface TickProps {
  x?: number;
  y?: number;
  payload?: { value: string };
  maxChars: number;
}

/** One-line axis label: long names are shortened (the full name stays in the tooltip, summary and table). */
function TopicTick({ x = 0, y = 0, payload, maxChars }: TickProps) {
  const full = payload?.value ?? "";
  return (
    <text x={x - 6} y={y} dy={4} textAnchor="end" fill="var(--text)" fontSize={12}>
      <title>{full}</title>
      {truncateLabel(full, maxChars)}
    </text>
  );
}

export function TopicPerformanceChart({ result }: { result: AnalysisResponse }) {
  const [narrow, setNarrow] = useState(false);
  const size = narrow ? SIZES.narrow : SIZES.wide;
  const data = topicData(result);
  const average = result.overall.percentage;
  const height = Math.max(160, data.length * ROW_HEIGHT + 56);
  const hasLowSample = data.some((d) => !d.sufficient);
  return (
    <ChartFigure
      title="Topic performance"
      summary={describeTopics(data, average)}
      footnote={hasLowSample ? "* Grey bar: too few responses to compare with other topics." : undefined}
      tableCaption="Success rate for each topic"
      columns={COLUMNS}
      rows={data}
      getRowKey={(d) => d.topic}
    >
      <ResponsiveContainer
        width="100%"
        height={height}
        initialDimension={{ width: 640, height }}
        onResize={(width) => setNarrow(width < NARROW_WIDTH)}
      >
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 28, right: narrow ? 40 : 52, bottom: 4, left: 0 }}
          accessibilityLayer={false}
        >
          <CartesianGrid stroke="var(--grid)" horizontal={false} />
          <XAxis
            type="number"
            domain={[0, 100]}
            ticks={[...size.ticks]}
            tickFormatter={(v: number) => `${v}%`}
            tick={{ fill: "var(--muted)", fontSize: 12 }}
            stroke="var(--border)"
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={size.labelWidth}
            tick={<TopicTick maxChars={size.maxChars} />}
            stroke="var(--border)"
            tickLine={false}
            interval={0}
          />
          <Tooltip
            cursor={{ fill: "var(--hover)" }}
            content={
              <ChartTooltip<TopicDatum>
                render={(d) => (
                  <>
                    <strong>{d.topic}</strong>
                    <br />
                    Success rate {formatPercent(d.successRate)}
                    {!d.sufficient && (
                      <>
                        <br />
                        Too few responses to compare
                      </>
                    )}
                  </>
                )}
              />
            }
          />
          {average !== null && (
            <ReferenceLine
              x={average}
              stroke="var(--text)"
              strokeDasharray="4 3"
              label={{ value: `Average ${formatPercent(average)}`, position: "top", fill: "var(--muted)", fontSize: 12 }}
            />
          )}
          <Bar dataKey="successRate" radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={false}>
            {data.map((d) => (
              <Cell key={d.topic} fill={d.sufficient ? "var(--series-1)" : "var(--series-muted)"} />
            ))}
            {data.length <= MAX_LABELLED && (
              <LabelList
                dataKey="successRate"
                position="right"
                formatter={(v: unknown) => formatPercent(typeof v === "number" ? v : null)}
                fill="var(--text)"
                fontSize={12}
              />
            )}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartFigure>
  );
}
