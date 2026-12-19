# QuizMetrics QA audit

Date: 2026-12-19. Scope: the repository as delivered in `QuizMetrics-Phase6.zip` plus the
Phase 7 and 8 frontend work.

## What could and could not be run

| Area | Status |
|---|---|
| Frontend unit/component tests, typecheck, production build | **Run.** 116 tests pass; `tsc` clean; build succeeds. |
| Frontend accessibility (axe-core 4.10.2, WCAG 2.0/2.1/2.2 A+AA and best-practice rules) | **Run** in Chromium on 4 screens × 3 widths (320/768/1280) × light/dark = 24 scans: 0 violations. The scanner was checked against a deliberately broken page and flagged 8 issues, so a clean result is meaningful. Axe cannot judge everything (reading order, meaning of text alternatives): those were reviewed by hand. |
| Frontend responsive behaviour | **Run**: no horizontal overflow in those 24 cases, and with 15 long-named topics at 320 and 1280 px. |
| Frontend dependency audit | **Run**: `npm audit --omit=dev` found 0 vulnerabilities. |
| Backend CSV validation | **Partly run.** `csv_validation.py` was executed for real (pandas 3.0.5, numpy 2.5.3) on 38 edge-case inputs, using two tiny stand-ins for `app.core.exceptions` and `app.schemas.uploads`, which are missing from the zip. The stand-ins are not in this repo. Results below. |
| Backend test suite (`pytest`) | **NOT RUN.** The zip lacks `app/analytics/`, `app/core/config.py`, `app/core/exceptions.py`, `app/core/error_handlers.py`, `app/api/deps.py`, `app/schemas/errors.py`, `app/schemas/uploads.py`, the health/info/uploads routes and `tests/conftest.py`; the tests cannot import. No result is claimed. |
| Backend calculations (scores, pass rate, difficulty, topics) | **NOT AUDITED.** They live in `app/analytics/`, which was not provided. The test file's expected numbers (e.g. 56.25 % overall for the 12-row classroom) were checked by hand and are internally consistent, but that does not test the engine. |
| Backend privacy handling, error handlers, logging | **Partly read.** Route, size-limit middleware and schemas were read. Error handlers and logging were not provided. |
| Real browser ↔ real FastAPI integration | **NOT RUN** (backend not runnable). See `README.md` and `scripts/verify-integration.sh` for the commands. |

## Defects found and fixed (all reproduced before fixing)

| # | Defect | Evidence before | Fix |
|---|---|---|---|
| 1 | Settings shown rounded: pass mark 37.5 % displayed as "38 %", an easy threshold of 72.5 % as "73 %". The page misreported the configuration used. | `formatPercent(37.5, 0)` → `38%` | `formatSetting()` in `lib/format.ts`, used by `DashboardPage.tsx` |
| 2 | Distribution text claimed "The largest group is 0–49 %" for a 2–2 tie. | Probe output | `lib/chartData.ts` names tied groups / "every band has the same number" |
| 3 | Insight text said "1 points below" and "0 points below" (for a 0.04 gap). | Probe output | `describeGap()` in `lib/insights.ts`, used in `WeakTopicInsights.tsx` |
| 4 | Topic chart: long topic names wrapped to 5 lines and overlapped neighbouring labels; at 320 px the plot area was ≈60 px wide with only two axis ticks. Bar value labels were rounded to whole numbers while the text and table showed one decimal. | Screenshots at 320 and 1280 px with 15 topics | One-line truncated labels (full name in tooltip, summary and table), width-aware label column and ticks, `*` marker with a visible footnote for low-sample topics, one-decimal labels (`components/charts/TopicPerformanceChart.tsx`, `ChartFigure.tsx`) |
| 5 | A bodiless 502/503/504 (what the Vite proxy returns when the backend is down) was reported as "unexpected error (HTTP 502)". No timeout existed, and a 200 from the wrong server crashed the dashboard. | Real dev server with no backend (Phase 8) | Fixed in Phase 8: `apiClient.ts`, `analysisService.ts` |

Each fix has a regression test (`lib/__tests__/auditRegressions.test.ts`, additions to
`DashboardPage.test.tsx`, `charts.test.tsx`, `integrationErrors.test.ts`).

## Backend CSV validation: observed behaviour (no defect found)

All 38 probes behaved sensibly: BOM, CRLF, missing final newline, whitespace around values,
`1e1`, `.5`, `1.`, `+1` accepted; `1_0`, `0x1`, `Infinity`, `nan`, `inf`, `1e400`, Arabic-Indic
digits and `"1,5"` rejected as `invalid_number`; blank and comma-only lines skipped; row
numbers stay correct across a quoted newline; duplicate pairs reported on the 2nd and later
occurrences with `related_row`; limits are inclusive; non-UTF-8 → `invalid_encoding`;
oversized field → `malformed_csv`; header-only, BOM-only and whitespace-only files → the
expected file-level codes. Re-run it yourself: `python3 qa/probe_csv_validation.py`.

Not defects, but worth knowing:
- A semicolon-delimited file (common from European-locale Excel) fails with `missing_columns`
  and `found` holds one merged header cell. The message is correct; a "looks semicolon-separated"
  hint would be friendlier.
- Student ids `A` and `a` are treated as different students (case-sensitive). Confirm that is intended.

## Open risks (reasoned from code, **not reproduced**)

1. **Early 413 may look like a network error in the browser.** The size middleware answers
   before the body is read. Some browsers fail `fetch` instead of exposing the response when
   the server replies before the upload finishes; the user would then see "Could not reach the
   server" rather than "file too large". Needs the real backend and a >5 MiB file to confirm.
2. **Clicking "Dashboard" while an analysis is running** (possible when an earlier result
   exists) unmounts the upload page, which cancels the request silently. Rare; not fixed
   because it needs state moved up into `App`.
3. **Highest/lowest/median shown when the sample is below `min_students`** (the page also
   shows the server's note). Whether the backend nulls those values for tiny samples could not
   be checked without the analytics code.

## Commands to verify

```bash
# Frontend (everything here was run for this report)
cd frontend
npm install
npm run typecheck
npm test                      # 116 tests
npm run build
npm audit --omit=dev

# Backend CSV probe against the real validator (needs the backend deps installed)
python3 qa/probe_csv_validation.py

# Backend tests (could not be run for this report: modules missing from the zip)
cd backend && pytest

# Both servers + integration checks (see README.md for starting them)
./scripts/verify-integration.sh
```
