import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { distributionData, describeDistribution, type DistributionDatum } from "../../lib/chartData";
import { formatNumber } from "../../lib/format";
import type { AnalysisResponse } from "../../types/api";
import { ChartFigure } from "./ChartFigure";
import { ChartTooltip } from "./ChartTooltip";

const COLUMNS = [
  { header: "Score band", cell: (d: DistributionDatum) => d.band },
  { header: "Students", cell: (d: DistributionDatum) => formatNumber(d.students), numeric: true },
];

export function ScoreDistributionChart({ result }: { result: AnalysisResponse }) {
  const data = distributionData(result);
  return (
    <ChartFigure
      title="Score distribution"
      summary={describeDistribution(data)}
      tableCaption="Students in each score band"
      columns={COLUMNS}
      rows={data}
      getRowKey={(d) => d.band}
    >
      <ResponsiveContainer width="100%" height={260} initialDimension={{ width: 480, height: 260 }}>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: 0 }} accessibilityLayer={false}>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis dataKey="band" tick={{ fill: "var(--muted)", fontSize: 12 }} stroke="var(--border)" tickLine={false} />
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
              <ChartTooltip<DistributionDatum>
                render={(d) => (
                  <>
                    <strong>{d.band}</strong>
                    <br />
                    {formatNumber(d.students)} {d.students === 1 ? "student" : "students"}
                  </>
                )}
              />
            }
          />
          <Bar dataKey="students" fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={56} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </ChartFigure>
  );
}
