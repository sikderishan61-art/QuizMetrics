# QuizMetrics (Phase 8: frontend + backend integration)

```
backend/    FastAPI service: POST /api/v1/analysis
frontend/   React + TypeScript + Vite + Recharts dashboard
samples/    valid.csv (8 students, 6 questions, 3 topics) and invalid.csv (3 row problems)
scripts/    verify-integration.sh
```

The frontend only ever shows what `POST /api/v1/analysis` returns. There is no mock data in
`frontend/src` outside `src/test/` (used by the unit tests only).

## 1. Run the backend (terminal 1)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
# If the backend folder has a requirements.txt / pyproject.toml, use that instead of this line:
pip install fastapi "uvicorn[standard]" python-multipart pandas numpy pydantic-settings
uvicorn app.main:app --reload --port 8000
```

Check it: <http://localhost:8000/docs> opens the API docs.

## 2. Run the frontend (terminal 2)

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. In development Vite forwards `/api/*` to
`http://localhost:8000` (see `frontend/vite.config.ts`), so the browser stays same-origin and
CORS is not involved.

## 3. Verify the integration

Automated, against the two running servers (terminal 3, from the repository root):

```bash
./scripts/verify-integration.sh
```

It uploads `samples/valid.csv` and `samples/invalid.csv` to the backend directly and through
the Vite proxy, and checks the response sections, the `invalid_csv` error report (row and
column for each problem), the 415 for a non-CSV name, a query option, and the CORS preflight.
It exits non-zero if anything fails.

By hand in the browser (<http://localhost:5173>):

| Step | Expected |
|---|---|
| Upload `samples/valid.csv`, click **Analyse results** | Button shows "Analysing…", then the dashboard: 8 students, 6 questions, 3 topics, weak-topic insights (Geometry is built to be the weakest) |
| Upload `samples/invalid.csv` | Red panel "The CSV has 3 problem(s) in 2 row(s)" with a table of row, column, problem and value |
| Upload any non-`.csv` file | "Only .csv files can be uploaded." before anything is sent |
| Stop the backend (Ctrl+C), analyse again | "Could not reach the server." with a hint and a **Try again** button; start the backend and click it |

Tests:

```bash
cd backend  && pytest          # backend unit + HTTP integration tests
cd frontend && npm test        # 93 component/service tests
cd frontend && npm run build   # typecheck + production build
```

## Production build

```bash
cd frontend
VITE_API_BASE_URL=https://api.example.com npm run build
```

With a different API origin, add the frontend's origin to the backend's `cors_origins`
setting. If the API is served from the same origin (reverse proxy), leave
`VITE_API_BASE_URL` empty.

## Error handling in the client

| Situation | What the user sees |
|---|---|
| Backend envelope `{error:{code,message,details}}` (400/405/411/413/415/422/500) | The backend's message; for `invalid_csv` a row/column table; for `validation_error` the offending parameters |
| Backend down: connection refused, DNS, CORS, or a proxy 502/503/504 with no JSON body | "Could not reach the server." + hint + Try again |
| No answer within 60 s | "The server took too long to respond." + Try again |
| 200 that is not an analysis (wrong server, wrong `VITE_API_BASE_URL`) | "The server's response was not in the expected format." |
| Other non-JSON error | "The server returned an unexpected error (HTTP n)." |
