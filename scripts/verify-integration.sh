#!/usr/bin/env bash
# Checks the running frontend + backend against each other. Nothing is mocked: every request
# goes to the real servers. Start both first (see README.md), then run from the repo root:
#
#   ./scripts/verify-integration.sh
#
# Optional: BACKEND=http://localhost:8000 FRONTEND=http://localhost:5173 ./scripts/verify-integration.sh
set -u
BACKEND="${BACKEND:-http://localhost:8000}"
FRONTEND="${FRONTEND:-http://localhost:5173}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
VALID="$HERE/samples/valid.csv"
INVALID="$HERE/samples/invalid.csv"
fail=0

check() { # check "<name>" <command...>   (command succeeds = pass)
  local name="$1"; shift
  if "$@" >/dev/null 2>&1; then echo "PASS  $name"; else echo "FAIL  $name"; fail=1; fi
}

# post <base> <file> [filename] -> writes body to $BODY, prints the HTTP status
BODY="$(mktemp)"; trap 'rm -f "$BODY"' EXIT
post() { curl -s -o "$BODY" -w '%{http_code}' -X POST "$1/api/v1/analysis" -F "file=@$2;filename=${3:-$(basename "$2")};type=text/csv"; }
json() { python3 -c "import json,sys; d=json.load(open('$BODY')); $1"; }

echo "Backend:  $BACKEND"
echo "Frontend: $FRONTEND"
echo

status=$(post "$BACKEND" "$VALID" 2>/dev/null)
if [ "$status" = "000" ]; then
  echo "FAIL  backend is not reachable at $BACKEND — start it first (see README.md)"; exit 1
fi
check "backend: valid CSV returns 200" test "$status" = 200
check "backend: response has all documented sections" json "
assert set(d)=={'filename','validation','config','data_quality','overall','students','anonymous_students','questions','question_difficulty_counts','topics'}, sorted(d)"
check "backend: analytics are populated (students, questions, topics)" json "
assert d['overall']['n_students']==8 and d['overall']['n_questions']==6 and len(d['topics'])==3 and d['overall']['percentage'] is not None"
check "backend: anonymous table never contains student ids" bash -c "! grep -q 'student0' '$BODY'"

status=$(post "$BACKEND" "$INVALID")
check "backend: bad rows return 422" test "$status" = 422
check "backend: error uses {error:{code,message,details}} with invalid_csv" json "
assert set(d)=={'error'} and set(d['error'])=={'code','message','details'} and d['error']['code']=='invalid_csv'"
check "backend: report lists row + column for each problem" json "
errs=d['error']['details']['errors']; assert len(errs)==3 and all(e['row'] and e['column'] for e in errs), errs"

status=$(post "$BACKEND" "$VALID" results.xlsx)
check "backend: non-.csv name returns 415 unsupported_media_type" bash -c "test '$status' = 415"
check "backend: query option is applied (pass_mark_percent=90)" bash -c "
  curl -s -X POST '$BACKEND/api/v1/analysis?pass_mark_percent=90' -F 'file=@$VALID;type=text/csv' |
  python3 -c \"import json,sys; d=json.load(sys.stdin); assert d['config']['pass_mark_percent']==90.0\""

check "backend: CORS preflight from the Vite origin allows POST" bash -c "
  curl -s -i -X OPTIONS '$BACKEND/api/v1/analysis' -H 'Origin: http://localhost:5173' -H 'Access-Control-Request-Method: POST' |
  grep -qi 'access-control-allow-methods:.*POST'"

echo
status=$(post "$FRONTEND" "$VALID" 2>/dev/null)
if [ "$status" = "000" ]; then
  echo "FAIL  frontend dev server is not reachable at $FRONTEND"; fail=1
else
  check "frontend proxy: /api/v1/analysis reaches the backend (200)" test "$status" = 200
  check "frontend proxy: same analysis as the backend" json "
assert d['overall']['n_students']==8 and len(d['topics'])==3"
  status=$(post "$FRONTEND" "$INVALID")
  check "frontend proxy: 422 invalid_csv passes through unchanged" bash -c "test '$status' = 422 && grep -q invalid_csv '$BODY'"
fi

echo
if [ "$fail" = 0 ]; then echo "All integration checks passed."; else echo "Some checks FAILED."; fi
exit "$fail"
