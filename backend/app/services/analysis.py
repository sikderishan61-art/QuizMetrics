"""Glue between CSV validation (Phase 3) and the analytics engine (Phase 4).

Pure function of its inputs: bytes in, response model out, nothing stored.
"""

from app.analytics import AnalyticsConfig, AnalyticsEngine, AnalyticsInputError
from app.core.exceptions import UnprocessableEntityError
from app.schemas.analysis import AnalysisResponse
from app.services.csv_validation import REQUIRED_COLUMNS, check_quiz_csv


def run_analysis(
    content: bytes,
    *,
    filename: str | None,
    config: AnalyticsConfig,
    max_bytes: int,
    max_rows: int,
    max_errors: int,
) -> AnalysisResponse:
    """Validate ``content`` as a quiz-results CSV and analyse it.

    Raises ``AppError`` subclasses: file-level validation errors as raised by
    ``check_quiz_csv``, ``invalid_csv`` (422) when rows have problems (details carry the full
    validation report with row and column information), and ``analysis_not_possible`` (422)
    if the analytics engine rejects otherwise valid data.
    """
    report, frame = check_quiz_csv(
        content,
        max_bytes=max_bytes,
        max_rows=max_rows,
        max_errors=max_errors,
        filename=filename,
    )
    if not report.valid:
        summary = report.summary
        raise UnprocessableEntityError(
            f"The CSV has {summary.error_count} problem(s) in {summary.invalid_rows} row(s). "
            "Fix them and upload the file again.",
            code="invalid_csv",
            details=report.model_dump(mode="json"),
        )

    try:
        result = AnalyticsEngine(config).analyze(frame[list(REQUIRED_COLUMNS)])
    except AnalyticsInputError as exc:
        raise UnprocessableEntityError(
            str(exc),
            code="analysis_not_possible",
            details={"problems": exc.problems},
        ) from exc

    return AnalysisResponse(
        filename=report.filename,
        validation=report.summary,
        **result.to_dict(),
    )
