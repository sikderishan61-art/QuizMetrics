"""Unit tests for app.services.analysis and the check_quiz_csv refactor."""

import pytest

from app.analytics import AnalyticsConfig
from app.core.exceptions import AppError, UnprocessableEntityError
from app.schemas.analysis import AnalysisResponse
from app.services.analysis import run_analysis
from app.services.csv_validation import check_quiz_csv, validate_quiz_csv

LIMITS = {"max_bytes": 1_000_000, "max_rows": 1000, "max_errors": 100}
CONFIG = AnalyticsConfig(
    pass_mark_percent=50, min_students=2, min_responses_per_question=2, min_responses_per_topic=2
)

ROWS = [
    ["S1", "Q1", "Algebra", "8", "10"],
    ["S1", "Q2", "Geometry", "1", "2"],
    ["S2", "Q1", "Algebra", "4", "10"],
    ["S2", "Q2", "Geometry", "2", "2"],
]


def analyse(content: bytes, config: AnalyticsConfig = CONFIG, **overrides):
    return run_analysis(content, filename="r.csv", config=config, **{**LIMITS, **overrides})


def test_valid_csv_gives_an_analysis_response(make_csv):
    result = analyse(make_csv(ROWS))
    assert isinstance(result, AnalysisResponse)
    assert result.filename == "r.csv"
    assert result.validation.total_rows == 4 and result.validation.error_count == 0
    # S1: 9/12 = 75%, S2: 6/12 = 50%; overall 15/24 = 62.5%
    assert result.overall.percentage == pytest.approx(62.5)
    assert result.students.median_percentage == pytest.approx(62.5)
    assert result.students.n_passed == 2
    # Geometry 3/4 = 75%, Algebra 12/20 = 60%: strongest topic first.
    assert [t.topic for t in result.topics] == ["Geometry", "Algebra"]


def test_config_is_passed_through(make_csv):
    strict = AnalyticsConfig(pass_mark_percent=80, min_students=2)
    result = analyse(make_csv(ROWS), strict)
    assert result.students.n_passed == 0
    assert result.config.pass_mark_percent == 80.0


def test_the_response_matches_what_the_engine_computes(make_csv):
    from app.analytics import AnalyticsEngine
    import pandas as pd

    content = make_csv(ROWS)
    direct = AnalyticsEngine(CONFIG).analyze(
        pd.DataFrame(ROWS, columns=["student_id", "question_id", "topic", "marks_obtained", "max_marks"])
    )
    result = analyse(content)
    assert result.overall.percentage == pytest.approx(direct.overall.percentage)
    assert result.students.median_percentage == pytest.approx(direct.students.median_percentage)


def test_row_problems_raise_invalid_csv_with_the_full_report(make_csv):
    rows = [["S1", "Q1", "A", "9", "5"], ["S1", "Q1", "A", "1", "5"]]
    with pytest.raises(UnprocessableEntityError) as exc_info:
        analyse(make_csv(rows))
    error = exc_info.value
    assert (error.status_code, error.code) == (422, "invalid_csv")
    assert error.details["valid"] is False
    assert error.details["summary"]["error_count"] == 2
    assert {(e["code"], e["row"]) for e in error.details["errors"]} == {
        ("marks_exceed_max", 2),
        ("duplicate_pair", 3),
    }


def test_file_level_errors_propagate_unchanged():
    with pytest.raises(AppError) as exc_info:
        analyse(b"")
    assert exc_info.value.code == "empty_file"


def test_limits_are_forwarded(make_csv):
    with pytest.raises(AppError) as exc_info:
        analyse(make_csv(ROWS), max_rows=3)
    assert exc_info.value.code == "too_many_rows"


# --------------------------------------------------------------------------- refactor guard


def test_check_quiz_csv_returns_report_and_parsed_table(make_csv):
    report, frame = check_quiz_csv(make_csv(ROWS), **LIMITS, filename="r.csv")
    assert report.valid is True
    assert list(frame.columns) == [
        "student_id",
        "question_id",
        "topic",
        "marks_obtained",
        "max_marks",
    ]
    assert list(frame.index) == [2, 3, 4, 5]  # file line numbers
    assert frame.iloc[0].tolist() == ["S1", "Q1", "Algebra", "8", "10"]


def test_check_quiz_csv_keeps_extra_columns_lowercased(make_csv):
    header = ["Student_ID", "Question_ID", "Topic", "Marks_Obtained", "Max_Marks", "Comment"]
    report, frame = check_quiz_csv(
        make_csv([[*row, "x"] for row in ROWS], header=header), **LIMITS
    )
    assert report.valid is True
    assert "comment" in frame.columns


def test_validate_quiz_csv_is_unchanged_in_behaviour(make_csv):
    content = make_csv(ROWS)
    report, _ = check_quiz_csv(content, **LIMITS, filename="r.csv")
    assert validate_quiz_csv(content, **LIMITS, filename="r.csv") == report
