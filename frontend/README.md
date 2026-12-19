# QuizMetrics frontend (Phase 8)

React 19 + TypeScript + Vite. Runtime dependencies: `react`, `react-dom`, `recharts`.

## Run

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173, proxies /api to http://localhost:8000
npm test           # Vitest (jsdom + Testing Library)
npm run typecheck
npm run build
```

Start the backend separately (`uvicorn app.main:app --reload` from `backend/`).
For a build served from another origin set `VITE_API_BASE_URL` (see `.env.example`) and
add that origin to the backend's `cors_origins`.

## Structure

```
src/
  types/api.ts            Typed contract for POST /api/v1/analysis (mirrors schemas/analysis.py)
  services/
    apiClient.ts          fetch wrapper: URL building, error envelope handling
    apiError.ts           ApiError + helpers for invalid_csv / validation_error details
    analysisService.ts    analyseCsv(file, options, signal)
  hooks/useAnalysis.ts    idle/loading/success/error state, cancels superseded requests
  lib/                    format.ts, options.ts, insights.ts (weak topics, hardest questions),
                          chartData.ts (chart rows + plain-language chart descriptions)
  components/charts/      ChartFigure (text summary + data table + aria-hidden graphic), ScoreDistributionChart,
                          TopicPerformanceChart, DifficultyChart, ChartTooltip
  components/             WeakTopicInsights, EmptyState, Button, Alert, Card, StatCard, DataTable, BarList, DifficultyBadge,
                          LoadingState, ErrorPanel, ErrorBoundary, FileField, NumberField, AppLayout
  pages/                  UploadPage, DashboardPage
```

## Backend contract used

`POST /api/v1/analysis`, multipart field `file`, optional query parameters
(`pass_mark_percent`, `missing_policy`, `easy_threshold_percent`, `hard_threshold_percent`,
`min_*`). Success is `AnalysisResponse`; errors use `{ "error": { code, message, details } }`.
The upload page exposes pass mark, missing-answer policy and the two difficulty thresholds;
blank fields are not sent, so backend defaults apply.

## Dashboard (Phase 7)

`DashboardPage` takes the request state (`idle | loading | error | success`) and renders a
loading indicator, the shared `ErrorPanel`, an empty state (no responses to analyse) or the
dashboard: key metrics (average score, pass rate, students, questions), weak-topic insights,
score distribution, question difficulty, topic performance, the anonymous student table and
the question/topic tables.

- **Real data only.** Every number comes from the `POST /api/v1/analysis` response. "Average
  score" is `overall.percentage` (marks-weighted). Insights are differences of response
  fields: a topic is *weak* when the API marks it `sufficient` and its success rate is below
  the overall average; "Needs attention" means it is also below `hard_threshold_percent`.
  Topics flagged `sufficient: false` are never ranked.
- **Privacy.** The student table and score distribution are hidden when the API reports too
  few students, and show the server's note instead.
- **Accessible charts.** Each chart is a `<figure>` with a visible plain-language summary
  (its accessible description), a "View data as a table" disclosure with the same numbers,
  and an `aria-hidden` graphic. Colour is never the only signal (axis labels, value labels,
  badges). Light and dark palettes are defined as CSS tokens.
- Currently the app reaches the dashboard only after a successful upload, so the loading and
  error states are exercised by tests and are ready for any future re-fetch.

## Backend integration (Phase 8)

See the repository `README.md` for run and verification commands. Client behaviour worth
knowing: `services/apiClient.ts` aborts requests after 60 s (`timeout` error), treats a
bodiless 502/503/504 as "server not reachable" (the Vite proxy answers that way when the
backend is down), and `services/analysisService.ts` rejects a 200 whose body is not shaped
like an `AnalysisResponse` instead of letting the dashboard render broken data.
