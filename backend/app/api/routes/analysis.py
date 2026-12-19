from typing import Annotated

from fastapi import APIRouter, File, Query, UploadFile
from starlette.concurrency import run_in_threadpool

from app.api.deps import SettingsDep
from app.core.exceptions import UnprocessableEntityError, UnsupportedMediaTypeError
from app.schemas.analysis import AnalysisQuery, AnalysisResponse
from app.schemas.errors import ErrorResponse
from app.services.analysis import run_analysis

router = APIRouter(prefix="/analysis", tags=["analysis"])


@router.post(
    "",
    response_model=AnalysisResponse,
    summary="Validate a quiz-results CSV and analyse it",
    responses={
        400: {"model": ErrorResponse, "description": "Not UTF-8 text, or not readable as CSV"},
        411: {"model": ErrorResponse, "description": "Chunked upload without Content-Length"},
        413: {"model": ErrorResponse, "description": "Upload larger than the size limit"},
        415: {"model": ErrorResponse, "description": "Not a .csv file"},
        422: {
            "model": ErrorResponse,
            "description": (
                "Invalid query parameters (validation_error), an unusable file (empty_file, "
                "no_data_rows, missing_columns, duplicate_columns, too_many_rows), or rows "
                "with problems (invalid_csv; details hold the row and column report)"
            ),
        },
    },
)
async def analyse_upload(
    settings: SettingsDep,
    params: Annotated[AnalysisQuery, Query()],
    file: Annotated[UploadFile, File(description="Quiz-results CSV file")],
) -> AnalysisResponse:
    """Upload a CSV (multipart field ``file``) and get the full analysis back.

    The CSV must have the columns student_id, question_id, topic, marks_obtained and
    max_marks. It is validated first; if any row has a problem nothing is analysed and a
    422 ``invalid_csv`` error lists every problem with its row and column. Otherwise the
    response contains overall weighted performance, student statistics (median, pass rate,
    highest and lowest), an anonymous student table, question success rates and difficulty,
    and topic performance.

    The file is processed in memory and discarded; no uploaded record is stored. A student/
    question pair with no row is a missing response, handled by ``missing_policy``. Rows with
    empty marks are rejected by validation.
    """
    try:
        config = params.to_config()
    except ValueError as exc:  # defensive: AnalysisQuery already validates these
        raise UnprocessableEntityError(str(exc), code="invalid_parameters") from exc

    filename = file.filename or ""
    try:
        if not filename.lower().endswith(".csv"):
            raise UnsupportedMediaTypeError(
                "Only .csv files can be uploaded.",
                details={"filename": filename[:100]},
            )
        # Read one byte past the limit so an oversized file is detected without reading it all.
        content = await file.read(settings.max_upload_bytes + 1)
    finally:
        await file.close()

    return await run_in_threadpool(
        run_analysis,
        content,
        filename=filename,
        config=config,
        max_bytes=settings.max_upload_bytes,
        max_rows=settings.max_upload_rows,
        max_errors=settings.max_reported_errors,
    )
