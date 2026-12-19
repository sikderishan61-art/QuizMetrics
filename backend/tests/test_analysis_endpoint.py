"""HTTPX integration tests for POST /api/v1/analysis.

These drive the real FastAPI app through ``httpx.AsyncClient`` and an ASGI transport, so the
whole stack runs: middleware, multipart parsing, validation, analytics, error handlers.
"""

import asyncio
import contextlib
import json
from collections.abc import AsyncIterator

import httpx
import pytest

from app.core.config import Settings
from app.main import create_app

pytestmark = pytest.mark.anyio

URL = "/api/v1/analysis"

CLASSROOM = [
    ["A", "Q1", "Algebra", "8", "10"],
    ["A", "Q2", "Algebra", "5", "5"],
    ["A", "Q3", "Geometry", "1", "1"],
    ["B", "Q1", "Algebra", "5", "10"],
    ["B", "Q2", "Algebra", "1", "5"],
    ["B", "Q3", "Geometry", "0", "1"],
    ["C", "Q1", "Algebra", "10", "10"],
    ["C", "Q2", "Algebra", "3", "5"],
    ["C", "Q3", "Geometry", "1", "1"],
    ["D", "Q1", "Algebra", "2", "10"],
    ["D", "Q2", "Algebra", "0", "5"],
    ["D", "Q3", "Geometry", "0", "1"],
]
# Same data, but student D never answered Q1 (max 10): a missing response.
CLASSROOM_D_SKIPPED_Q1 = [row for row in CLASSROOM if row[:2] != ["D", "Q1"]]

SMALL_SAMPLES = {
    "pass_mark_percent": 50,
    "min_students": 3,
    "min_responses_per_question": 3,
    "min_responses_per_topic": 3,
}


@pytest.fixture
def anyio_backend():
    return "asyncio"


@contextlib.asynccontextmanager
async def api(**setting_overrides) -> AsyncIterator[httpx.AsyncClient]:
    settings = Settings(_env_file=None, environment="test", **setting_overrides)
    transport = httpx.ASGITransport(app=create_app(settings), raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield client


def upload(content: bytes, filename: str = "results.csv"):
    return {"file": (filename, content, "text/csv")}


def assert_error(response: httpx.Response, status: int, code: str) -> dict:
    assert response.status_code == status, response.text
    assert response.headers["content-type"].startswith("application/json")
    body = response.json()
    assert set(body) == {"error"}
    assert set(body["error"]) == {"code", "message", "details"}
    assert body["error"]["code"] == code
    return body["error"]


# --------------------------------------------------------------------------- success


async def test_analysis_returns_the_documented_response(make_csv):
    async with api() as client:
        response = await client.post(
            URL, params=SMALL_SAMPLES, files=upload(make_csv(CLASSROOM), "week1.csv")
        )
    assert response.status_code == 200, response.text
    body = response.json()
    assert set(body) == {
        "filename",
        "validation",
        "config",
        "data_quality",
        "overall",
        "students",
        "anonymous_students",
        "questions",
        "question_difficulty_counts",
        "topics",
    }
    assert body["filename"] == "week1.csv"
    assert body["validation"] == {
        "total_rows": 12,
        "valid_rows": 12,
        "invalid_rows": 0,
        "error_count": 0,
        "error_counts": {},
        "errors_truncated": False,
    }
    assert body["config"] == {
        "pass_mark_percent": 50.0,
        "missing_policy": "exclude",
        "easy_threshold_percent": 70.0,
        "hard_threshold_percent": 40.0,
        "min_students": 3,
        "min_responses_per_question": 3,
        "min_responses_per_topic": 3,
    }

    assert body["overall"]["percentage"] == pytest.approx(56.25)
    assert body["overall"]["total_marks_obtained"] == 36
    assert body["overall"]["total_max_marks"] == 64

    students = body["students"]
    assert students["sufficient"] is True and students["note"] is None
    assert students["median_percentage"] == pytest.approx(62.5)
    assert students["pass_rate_percent"] == pytest.approx(50.0)
    assert students["n_passed"] == 2
    assert students["highest_percentage"] == pytest.approx(87.5)
    assert students["lowest_percentage"] == pytest.approx(12.5)

    anonymous = body["anonymous_students"]
    assert anonymous["sufficient"] is True
    assert [row["label"] for row in anonymous["table"]] == ["S01", "S02", "S03", "S04"]
    assert [row["rank"] for row in anonymous["table"]] == [1, 1, 3, 4]
    assert sum(band["n_students"] for band in anonymous["distribution"]) == 4

    questions = {q["question_id"]: q for q in body["questions"]}
    assert questions["Q1"]["success_rate_percent"] == pytest.approx(62.5)
    assert questions["Q2"]["success_rate_percent"] == pytest.approx(45.0)
    assert questions["Q3"]["success_rate_percent"] == pytest.approx(50.0)
    assert {q["difficulty"] for q in questions.values()} == {"medium"}
    assert body["question_difficulty_counts"] == {
        "easy": 0,
        "medium": 3,
        "hard": 0,
        "unclassified": 0,
    }

    assert [t["topic"] for t in body["topics"]] == ["Algebra", "Geometry"]
    assert body["topics"][0]["success_rate_percent"] == pytest.approx(34 * 100 / 60)

    assert body["data_quality"]["n_input_rows"] == 12
    assert body["data_quality"]["n_absent_pairs"] == 0
    assert "NaN" not in response.text


async def test_defaults_apply_without_query_parameters(make_csv):
    async with api() as client:
        response = await client.post(URL, files=upload(make_csv(CLASSROOM)))
    body = response.json()
    assert response.status_code == 200
    assert body["config"]["pass_mark_percent"] == 40.0
    assert body["config"]["min_students"] == 5
    # Four students is below the default minimum of five.
    assert body["students"]["sufficient"] is False
    assert "4 student(s)" in body["students"]["note"]
    assert body["anonymous_students"]["sufficient"] is False
    assert body["anonymous_students"]["table"] == []
    assert body["question_difficulty_counts"]["unclassified"] == 3
    assert all(q["difficulty"] is None for q in body["questions"])


async def test_query_parameters_change_the_analysis(make_csv):
    params = {**SMALL_SAMPLES, "pass_mark_percent": 90}
    async with api() as client:
        response = await client.post(URL, params=params, files=upload(make_csv(CLASSROOM)))
    body = response.json()
    assert body["students"]["n_passed"] == 0
    assert body["students"]["pass_rate_percent"] == 0.0
    assert body["config"]["pass_mark_percent"] == 90.0


async def test_difficulty_thresholds_are_configurable(make_csv):
    params = {**SMALL_SAMPLES, "easy_threshold_percent": 60, "hard_threshold_percent": 48}
    async with api() as client:
        response = await client.post(URL, params=params, files=upload(make_csv(CLASSROOM)))
    difficulty = {q["question_id"]: q["difficulty"] for q in response.json()["questions"]}
    assert difficulty == {"Q1": "easy", "Q2": "hard", "Q3": "medium"}


async def test_missing_policy_is_applied(make_csv):
    content = make_csv(CLASSROOM_D_SKIPPED_Q1)
    async with api() as client:
        excluded = await client.post(
            URL, params={**SMALL_SAMPLES, "missing_policy": "exclude"}, files=upload(content)
        )
        zeroed = await client.post(
            URL, params={**SMALL_SAMPLES, "missing_policy": "zero"}, files=upload(content)
        )
    excluded, zeroed = excluded.json(), zeroed.json()

    assert excluded["overall"]["percentage"] == pytest.approx(34 * 100 / 54)
    assert excluded["data_quality"]["n_absent_pairs"] == 1
    assert excluded["data_quality"]["n_imputed_rows"] == 0

    assert zeroed["overall"]["percentage"] == pytest.approx(34 * 100 / 64)
    assert zeroed["data_quality"]["missing_policy"] == "zero"
    assert zeroed["data_quality"]["n_imputed_rows"] == 1
    q1 = next(q for q in zeroed["questions"] if q["question_id"] == "Q1")
    assert (q1["n_responses"], q1["n_imputed"]) == (4, 1)


async def test_extra_columns_and_different_header_case_are_accepted(make_csv):
    header = ["Student_ID", "Question_ID", "Topic", "Marks_Obtained", "Max_Marks", "comment"]
    rows = [[*row, "ok"] for row in CLASSROOM]
    async with api() as client:
        response = await client.post(
            URL, params=SMALL_SAMPLES, files=upload(make_csv(rows, header=header))
        )
    assert response.status_code == 200
    assert response.json()["overall"]["percentage"] == pytest.approx(56.25)


# --------------------------------------------------------------------------- row-level problems


async def test_rows_with_problems_return_422_with_row_and_column_information(make_csv):
    rows = [
        ["S1", "Q1", "Algebra", "4", "5"],
        ["S1", "Q1", "Algebra", "7", "5"],  # duplicate pair and marks above the maximum
        ["", "Q2", "Algebra", "1", "5"],  # empty student id
    ]
    async with api() as client:
        response = await client.post(URL, files=upload(make_csv(rows)))
    error = assert_error(response, 422, "invalid_csv")
    assert "3 problem(s) in 2 row(s)" in error["message"]

    report = error["details"]
    assert report["valid"] is False
    assert report["summary"]["error_count"] == 3
    assert report["summary"]["error_counts"] == {
        "duplicate_pair": 1,
        "marks_exceed_max": 1,
        "empty_identifier": 1,
    }
    found = {(e["code"], e["row"], e["column"]) for e in report["errors"]}
    assert found == {
        ("duplicate_pair", 3, "student_id, question_id"),
        ("marks_exceed_max", 3, "marks_obtained"),
        ("empty_identifier", 4, "student_id"),
    }
    assert "overall" not in response.text  # nothing was analysed


@pytest.mark.parametrize(
    ("row", "code"),
    [
        (["S1", "Q1", "A", "abc", "5"], "invalid_number"),
        (["S1", "Q1", "A", "-1", "5"], "negative_marks"),
        (["S1", "Q1", "A", "1", "0"], "zero_max_marks"),
        (["S1", "Q1", "A", "6", "5"], "marks_exceed_max"),
        (["S1", "Q1", "", "1", "5"], "missing_value"),
        (["S1", "Q1", "A", "", "5"], "missing_value"),  # blank marks are rejected, not "missing"
    ],
)
async def test_each_kind_of_bad_row_is_rejected(make_csv, row, code):
    async with api() as client:
        response = await client.post(URL, files=upload(make_csv([row])))
    error = assert_error(response, 422, "invalid_csv")
    assert [e["code"] for e in error["details"]["errors"]] == [code]
    assert error["details"]["errors"][0]["row"] == 2


async def test_reported_problems_are_capped_but_counted(make_csv):
    rows = [["", f"Q{n}", "A", "1", "5"] for n in range(10)]
    async with api(max_reported_errors=3) as client:
        response = await client.post(URL, files=upload(make_csv(rows)))
    report = assert_error(response, 422, "invalid_csv")["details"]
    assert len(report["errors"]) == 3
    assert report["summary"]["error_count"] == 10
    assert report["summary"]["errors_truncated"] is True


# --------------------------------------------------------------------------- file-level errors


async def test_empty_file(make_csv):
    async with api() as client:
        response = await client.post(URL, files=upload(b""))
    assert_error(response, 422, "empty_file")


async def test_header_only_file(make_csv):
    async with api() as client:
        response = await client.post(URL, files=upload(make_csv([])))
    assert_error(response, 422, "no_data_rows")


async def test_missing_required_columns(make_csv):
    content = make_csv([["S1", "Q1", "4"]], header=["student_id", "question_id", "marks_obtained"])
    async with api() as client:
        response = await client.post(URL, files=upload(content))
    error = assert_error(response, 422, "missing_columns")
    assert error["details"]["missing"] == ["topic", "max_marks"]


async def test_non_utf8_file():
    async with api() as client:
        response = await client.post(URL, files=upload(b"student_id\n\xff\xfe"))
    assert_error(response, 400, "invalid_encoding")


async def test_non_csv_extension(valid_csv):
    async with api() as client:
        response = await client.post(URL, files=upload(valid_csv, "results.xlsx"))
    error = assert_error(response, 415, "unsupported_media_type")
    assert error["details"] == {"filename": "results.xlsx"}


async def test_missing_file_field():
    async with api() as client:
        response = await client.post(URL, data={"something": "else"})
    error = assert_error(response, 422, "validation_error")
    assert any(detail["loc"] == ["body", "file"] for detail in error["details"])


async def test_get_is_not_allowed():
    async with api() as client:
        response = await client.get(URL)
    error = assert_error(response, 405, "method_not_allowed")
    assert "POST" in response.headers["allow"]
    assert error["message"] == "Method Not Allowed"


# --------------------------------------------------------------------------- limits


async def test_row_limit(make_csv):
    async with api(max_upload_rows=5) as client:
        response = await client.post(URL, files=upload(make_csv(CLASSROOM)))
    error = assert_error(response, 422, "too_many_rows")
    assert error["details"] == {"max_rows": 5}


async def test_row_limit_is_inclusive(make_csv):
    async with api(max_upload_rows=12) as client:
        response = await client.post(URL, params=SMALL_SAMPLES, files=upload(make_csv(CLASSROOM)))
    assert response.status_code == 200


async def test_file_larger_than_the_limit_is_rejected_by_the_route(valid_csv):
    # Small enough to get past the early Content-Length check, so the route enforces it.
    async with api(max_upload_bytes=50) as client:
        response = await client.post(URL, files=upload(valid_csv))
    error = assert_error(response, 413, "file_too_large")
    assert error["message"].startswith("The file is larger")
    assert error["details"] == {"max_bytes": 50}


async def test_file_exactly_at_the_limit_is_accepted(valid_csv):
    async with api(max_upload_bytes=len(valid_csv)) as client:
        response = await client.post(URL, files=upload(valid_csv))
    assert response.status_code == 200


async def test_huge_upload_is_rejected_from_content_length_before_the_body_is_read():
    huge = b"x" * (5 * 1024 * 1024 + 70_000)  # default limit plus more than the multipart room
    async with api() as client:
        response = await client.post(URL, files=upload(huge))
    error = assert_error(response, 413, "file_too_large")
    assert error["message"].startswith("The upload is larger")
    assert error["details"] == {"max_bytes": 5 * 1024 * 1024}


async def test_early_rejection_still_carries_cors_headers():
    huge = b"x" * (5 * 1024 * 1024 + 70_000)
    async with api() as client:
        response = await client.post(
            URL, files=upload(huge), headers={"Origin": "http://localhost:5173"}
        )
    assert response.status_code == 413
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"


async def test_chunked_upload_without_content_length_is_refused():
    async with api() as client:
        response = await client.post(
            URL, content=b"irrelevant", headers={"Transfer-Encoding": "chunked"}
        )
    assert_error(response, 411, "length_required")


@pytest.mark.parametrize("value", ["abc", "-5"])
async def test_invalid_content_length_header(value):
    async with api() as client:
        response = await client.post(URL, content=b"x", headers={"Content-Length": value})
    assert_error(response, 400, "bad_request")


async def test_the_early_check_does_not_apply_to_other_endpoints(valid_csv):
    huge = b"x" * (5 * 1024 * 1024 + 70_000)
    async with api() as client:
        response = await client.post("/api/v1/uploads/validate", files=upload(huge))
    error = assert_error(response, 413, "file_too_large")
    assert error["message"].startswith("The file is larger")  # the route's own check


# --------------------------------------------------------------------------- query parameters


@pytest.mark.parametrize(
    ("params", "field"),
    [
        ({"pass_mark_percent": 101}, "pass_mark_percent"),
        ({"pass_mark_percent": -1}, "pass_mark_percent"),
        ({"pass_mark_percent": "nan"}, "pass_mark_percent"),
        ({"pass_mark_percent": "abc"}, "pass_mark_percent"),
        ({"missing_policy": "bogus"}, "missing_policy"),
        ({"min_students": 0}, "min_students"),
        ({"min_responses_per_question": 0}, "min_responses_per_question"),
        ({"min_responses_per_topic": 1.5}, "min_responses_per_topic"),
        ({"surprise": 1}, "surprise"),
    ],
)
async def test_invalid_query_parameters_return_the_validation_envelope(valid_csv, params, field):
    async with api() as client:
        response = await client.post(URL, params=params, files=upload(valid_csv))
    error = assert_error(response, 422, "validation_error")
    assert any(detail["loc"] == ["query", field] for detail in error["details"])
    assert all(set(detail) == {"loc", "message", "type"} for detail in error["details"])


async def test_thresholds_must_be_ordered(valid_csv):
    params = {"easy_threshold_percent": 40, "hard_threshold_percent": 40}
    async with api() as client:
        response = await client.post(URL, params=params, files=upload(valid_csv))
    error = assert_error(response, 422, "validation_error")
    assert "hard_threshold_percent" in error["details"][0]["message"]


async def test_zero_policy_on_an_unreasonably_large_grid_is_a_clean_422(make_csv, monkeypatch):
    from app.analytics import prepare

    monkeypatch.setattr(prepare, "MAX_GRID_CELLS", 5)
    async with api() as client:
        response = await client.post(
            URL,
            params={**SMALL_SAMPLES, "missing_policy": "zero"},
            files=upload(make_csv(CLASSROOM_D_SKIPPED_Q1)),
        )
    error = assert_error(response, 422, "analysis_not_possible")
    assert "grid" in error["message"]


# --------------------------------------------------------------------------- safety


async def test_unexpected_failure_returns_a_generic_500(valid_csv, monkeypatch):
    def explode(*args, **kwargs):
        raise RuntimeError("secret database password")

    monkeypatch.setattr("app.api.routes.analysis.run_analysis", explode)
    async with api() as client:
        response = await client.post(URL, files=upload(valid_csv))
    error = assert_error(response, 500, "internal_error")
    assert error["message"] == "An unexpected error occurred."
    assert "secret" not in response.text


async def test_nothing_is_written_to_disk(make_csv, monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)
    async with api() as client:
        response = await client.post(URL, params=SMALL_SAMPLES, files=upload(make_csv(CLASSROOM)))
    assert response.status_code == 200
    assert list(tmp_path.iterdir()) == []


async def test_student_identifiers_are_not_returned(make_csv):
    rows = [
        [f"zebra-student-{n:03d}", "Q1", "Algebra", str(n % 6), "5"] for n in range(8)
    ]
    async with api() as client:
        response = await client.post(URL, params=SMALL_SAMPLES, files=upload(make_csv(rows)))
    assert response.status_code == 200
    assert "zebra" not in response.text
    assert response.json()["anonymous_students"]["table"][0]["label"] == "S01"


async def test_nothing_is_remembered_between_uploads(make_csv):
    content = make_csv([["S1", "Q1", "A", "1", "5"]])
    async with api() as client:
        first = await client.post(URL, files=upload(content))
        second = await client.post(URL, files=upload(content))
    assert first.status_code == second.status_code == 200  # a stored pair would be a duplicate
    assert first.json() == second.json()


async def test_concurrent_uploads_do_not_leak_into_each_other(make_csv):
    def one_student(marks: int) -> bytes:
        return make_csv([["S1", "Q1", "A", str(marks), "10"]])

    async with api() as client:
        responses = await asyncio.gather(
            *(
                client.post(URL, params={"min_students": 1}, files=upload(one_student(marks)))
                for marks in range(11)
            )
        )
    percentages = [r.json()["overall"]["percentage"] for r in responses]
    assert percentages == pytest.approx([marks * 10.0 for marks in range(11)])


# --------------------------------------------------------------------------- CORS and docs


async def test_cors_preflight_allows_post():
    async with api() as client:
        response = await client.options(
            URL,
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "POST",
            },
        )
    assert response.status_code == 200
    assert "POST" in response.headers["access-control-allow-methods"]


async def test_successful_response_carries_the_cors_header(valid_csv):
    async with api() as client:
        response = await client.post(
            URL, files=upload(valid_csv), headers={"Origin": "http://localhost:5173"}
        )
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"


async def test_openapi_documents_the_endpoint():
    async with api() as client:
        spec = (await client.get("/openapi.json")).json()
    operation = spec["paths"][URL]["post"]
    assert {"200", "400", "411", "413", "415", "422"} <= set(operation["responses"])
    documented = {p["name"] for p in operation["parameters"]}
    assert {
        "pass_mark_percent",
        "missing_policy",
        "easy_threshold_percent",
        "hard_threshold_percent",
        "min_students",
        "min_responses_per_question",
        "min_responses_per_topic",
    } <= documented
    schemas = spec["components"]["schemas"]
    assert {"AnalysisResponse", "OverallOut", "StudentsOut", "QuestionOut", "TopicOut"} <= set(
        schemas
    )
    json.dumps(spec)  # the schema is serialisable
