import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { describeDifficulty, difficultyData, type DifficultyDatum } from "../../lib/chartData";
import { formatNumber } from "../../lib/format";
import type { AnalysisResponse } from "../../types/api";
import { ChartFigure } from "./ChartFigure";
import { ChartTooltip } from "./ChartTooltip";

const FILL: Record<DifficultyDatum["key"], string> = {
  easy: "var(--easy)",
  medium: "var(--medium)",
  hard: "var(--hard)",
  unclassified: "var(--series-muted)",
};

const COLUMNS = [
  { header: "Difficulty", cell: (d: DifficultyDatum) => d.label },
  { header: "Questions", cell: (d: DifficultyDatum) => formatNumber(d.count), numeric: true },
];

/** Colour reinforces, but never carries, the meaning: each bar is named on the axis and labelled with its count. */
export function DifficultyChart({ result }: { result: AnalysisResponse }) {
  const data = difficultyData(result.question_difficulty_counts);
  return (
    <ChartFigure
      title="Question difficulty"
      summary={describeDifficulty(data)}
      tableCaption="Number of questions at each difficulty"
      columns={COLUMNS}
      rows={data}
      getRowKey={(d) => d.key}
    >
      <ResponsiveContainer width="100%" height={260} initialDimension={{ width: 480, height: 260 }}>
        <BarChart data={data} margin={{ top: 20, right: 8, bottom: 4, left: 0 }} accessibilityLayer={false}>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: "var(--text)", fontSize: 12 }} stroke="var(--border)" tickLine={false} />
          <YAxis
            allowDecimals={false}
            tick={{ fill: "var(--muted)", fontSize: 12 }}
            stroke="var(--border)"
            tickLine={false}
            width={36}
          />
          <Tooltip
            cursor={{ fill: "var(--hover)" }}
            content={
              <ChartTooltip<DifficultyDatum>
                render={(d) => (
                  <>
                    <strong>{d.label}</strong>
                    <br />
                    {formatNumber(d.count)} {d.count === 1 ? "question" : "questions"}
                  </>
                )}
              />
            }
          />
          <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={56} isAnimationActive={false}>
            {data.map((d) => (
              <Cell key={d.key} fill={FILL[d.key]} />
            ))}
            <LabelList dataKey="count" position="top" fill="var(--text)" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartFigure>
  );
}
