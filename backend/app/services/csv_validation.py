"""Validation of uploaded quiz-result CSV files.

Everything happens in memory: the bytes are decoded, parsed and checked, and a report is
returned. No uploaded record is written to disk or kept after the call returns.

Two kinds of problems are distinguished:

* File-level problems (empty file, wrong encoding, missing columns, size or row limit
  exceeded, ...) make the file unusable. They are raised as ``AppError`` subclasses and
  become an error response.
* Row-level problems (empty identifier, bad number, duplicate pair, ...) are collected into
  a ``ValidationReport`` so the user can fix every problem in one pass.
"""

import csv
import io
from collections import Counter
from collections.abc import Callable

import numpy as np
import pandas as pd

from app.core.exceptions import (
    BadRequestError,
    PayloadTooLargeError,
    UnprocessableEntityError,
)
from app.schemas.uploads import ValidationIssue, ValidationReport, ValidationSummary

REQUIRED_COLUMNS: tuple[str, ...] = (
    "student_id",
    "question_id",
    "topic",
    "marks_obtained",
    "max_marks",
)

DUPLICATE_COLUMN_LABEL = "student_id, question_id"
MAX_ECHOED_VALUE_CHARS = 100

_COLUMN_ORDER = {name: index for index, name in enumerate(REQUIRED_COLUMNS)}


def _clip(value: str) -> str:
    if len(value) <= MAX_ECHOED_VALUE_CHARS:
        return value
    return value[:MAX_ECHOED_VALUE_CHARS] + "..."


def _decode(content: bytes) -> str:
    try:
        # utf-8-sig drops the byte-order mark that Excel adds to "CSV UTF-8" files.
        return content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise BadRequestError(
            "The file is not valid UTF-8 text. Save it as 'CSV UTF-8' and upload it again.",
            code="invalid_encoding",
            details={"byte_offset": exc.start},
        ) from exc


def _read_table(text: str, *, max_rows: int) -> tuple[pd.DataFrame, list[ValidationIssue], int]:
    """Parse CSV text into a DataFrame of trimmed strings.

    Returns (frame, structural_issues, total_rows). The frame is indexed by the line number
    where each record starts and holds only records with the right number of values; records
    with a different number of values are reported as issues instead.
    """
    reader = csv.reader(io.StringIO(text, newline=""))
    try:
        header = next(reader, None) or []
        columns = [cell.strip().lower() for cell in header]

        missing = [name for name in REQUIRED_COLUMNS if name not in columns]
        if missing:
            raise UnprocessableEntityError(
                "The file is missing required column(s): " + ", ".join(missing) + ".",
                code="missing_columns",
                details={
                    "missing": missing,
                    "required": list(REQUIRED_COLUMNS),
                    "found": [cell.strip() for cell in header if cell.strip()][:50],
                },
            )
        duplicated = [name for name in REQUIRED_COLUMNS if columns.count(name) > 1]
        if duplicated:
            raise UnprocessableEntityError(
                "These column(s) appear more than once in the header: "
                + ", ".join(duplicated)
                + ".",
                code="duplicate_columns",
                details={"duplicated": duplicated},
            )

        width = len(columns)
        records: list[list[str]] = []
        line_numbers: list[int] = []
        structural: list[ValidationIssue] = []
        total_rows = 0
        last_line = reader.line_num  # line where the header ended

        for record in reader:
            start_line = last_line + 1
            last_line = reader.line_num
            if not any(cell.strip() for cell in record):
                continue  # blank line or a row of only empty cells
            total_rows += 1
            if total_rows > max_rows:
                raise UnprocessableEntityError(
                    f"The file has more than {max_rows} data rows, which is the limit.",
                    code="too_many_rows",
                    details={"max_rows": max_rows},
                )
            if len(record) != width:
                structural.append(
                    ValidationIssue(
                        code="wrong_column_count",
                        message=(
                            f"Expected {width} values to match the header but found {len(record)}."
                        ),
                        row=start_line,
                    )
                )
                continue
            records.append([cell.strip() for cell in record])
            line_numbers.append(start_line)
    except csv.Error as exc:
        raise BadRequestError(
            f"The file could not be read as CSV near line {reader.line_num}: {exc}",
            code="malformed_csv",
            details={"line": reader.line_num},
        ) from exc

    if total_rows == 0:
        raise UnprocessableEntityError(
            "The file has a header but no data rows.", code="no_data_rows"
        )

    frame = pd.DataFrame(
        records,
        columns=columns,
        index=pd.Index(line_numbers, dtype="int64"),
        dtype=object,
    )
    return frame, structural, total_rows


def _find_issues(df: pd.DataFrame) -> list[ValidationIssue]:
    issues: list[ValidationIssue] = []

    def add(
        mask: pd.Series,
        code: str,
        column: str,
        make_message: Callable[[int], str],
        *,
        show_value: bool = True,
    ) -> None:
        for row in df.index[mask.to_numpy()]:
            raw = df.at[row, column] if show_value else ""
            issues.append(
                ValidationIssue(
                    code=code,
                    message=make_message(int(row)),
                    row=int(row),
                    column=column,
                    value=_clip(raw) if raw != "" else None,
                )
            )

    student = df["student_id"]
    question = df["question_id"]
    topic = df["topic"]
    obtained_raw = df["marks_obtained"]
    maximum_raw = df["max_marks"]

    # Empty identifiers and topic.
    add(
        student == "",
        "empty_identifier",
        "student_id",
        lambda r: "student_id is empty.",
        show_value=False,
    )
    add(
        question == "",
        "empty_identifier",
        "question_id",
        lambda r: "question_id is empty.",
        show_value=False,
    )
    add(
        topic == "",
        "missing_value",
        "topic",
        lambda r: "topic is empty.",
        show_value=False,
    )

    # Numeric parsing. Anything that is not a finite number is invalid.
    obtained = pd.to_numeric(obtained_raw, errors="coerce").astype("float64")
    maximum = pd.to_numeric(maximum_raw, errors="coerce").astype("float64")
    obtained_ok = obtained.notna() & np.isfinite(obtained)
    maximum_ok = maximum.notna() & np.isfinite(maximum)

    for column, raw, ok in (
        ("marks_obtained", obtained_raw, obtained_ok),
        ("max_marks", maximum_raw, maximum_ok),
    ):
        add(
            raw == "",
            "missing_value",
            column,
            lambda r, c=column: f"{c} is empty.",
            show_value=False,
        )
        add(
            (raw != "") & ~ok,
            "invalid_number",
            column,
            lambda r, c=column: f"{c} must be a finite number (for example 4 or 2.5).",
        )

    # Range checks. Only rows whose numbers parsed are compared.
    add(
        obtained_ok & (obtained < 0),
        "negative_marks",
        "marks_obtained",
        lambda r: "marks_obtained cannot be negative.",
    )
    add(
        maximum_ok & (maximum < 0),
        "negative_max_marks",
        "max_marks",
        lambda r: "max_marks cannot be negative.",
    )
    add(
        maximum_ok & (maximum == 0),
        "zero_max_marks",
        "max_marks",
        lambda r: "max_marks must be greater than zero.",
    )
    add(
        obtained_ok & maximum_ok & (maximum > 0) & (obtained > maximum),
        "marks_exceed_max",
        "marks_obtained",
        lambda r: (
            f"marks_obtained ({df.at[r, 'marks_obtained']}) is greater than "
            f"max_marks ({df.at[r, 'max_marks']})."
        ),
    )

    # Duplicate student/question pairs (rows with an empty identifier are skipped).
    ids_present = (student != "") & (question != "")
    keys = (student + "\x1f" + question)[ids_present]
    first_row_for_key = {key: int(row) for row, key in reversed(list(keys.items()))}
    for row in keys.index[keys.duplicated(keep="first").to_numpy()]:
        first_row = first_row_for_key[keys[row]]
        issues.append(
            ValidationIssue(
                code="duplicate_pair",
                message=(
                    f"Duplicate pair: student_id '{_clip(student[row])}' already has an "
                    f"entry for question_id '{_clip(question[row])}' on row {first_row}."
                ),
                row=int(row),
                column=DUPLICATE_COLUMN_LABEL,
                value=_clip(f"{student[row]}, {question[row]}"),
                related_row=first_row,
            )
        )

    return issues


def check_quiz_csv(
    content: bytes,
    *,
    max_bytes: int,
    max_rows: int,
    max_errors: int,
    filename: str | None = None,
) -> tuple[ValidationReport, pd.DataFrame]:
    """Validate the bytes of an uploaded CSV; return the report and the parsed table.

    The table holds trimmed strings, one row per well-formed record, indexed by file line
    number, with the header names lower-cased. When ``report.valid`` is true it contains every
    data row. Raises an ``AppError`` subclass for file-level problems. Never stores anything.
    """
    if len(content) > max_bytes:
        raise PayloadTooLargeError(
            f"The file is larger than the {max_bytes}-byte limit.",
            code="file_too_large",
            details={"max_bytes": max_bytes},
        )

    text = _decode(content)
    if not text.strip():
        raise UnprocessableEntityError("The file is empty.", code="empty_file")

    df, structural, total_rows = _read_table(text, max_rows=max_rows)
    issues = structural + _find_issues(df)
    issues.sort(
        key=lambda i: (i.row or 0, _COLUMN_ORDER.get(i.column or "", 0), i.code)
    )

    invalid_rows = len({issue.row for issue in issues})
    summary = ValidationSummary(
        total_rows=total_rows,
        valid_rows=total_rows - invalid_rows,
        invalid_rows=invalid_rows,
        error_count=len(issues),
        error_counts=dict(Counter(issue.code for issue in issues)),
        errors_truncated=len(issues) > max_errors,
    )
    report = ValidationReport(
        filename=_clip(filename) if filename else None,
        valid=not issues,
        summary=summary,
        errors=issues[:max_errors],
    )
    return report, df


def validate_quiz_csv(
    content: bytes,
    *,
    max_bytes: int,
    max_rows: int,
    max_errors: int,
    filename: str | None = None,
) -> ValidationReport:
    """Validate the bytes of an uploaded CSV and return a report.

    Raises an ``AppError`` subclass for file-level problems. Never stores anything.
    """
    report, _ = check_quiz_csv(
        content,
        max_bytes=max_bytes,
        max_rows=max_rows,
        max_errors=max_errors,
        filename=filename,
    )
    return report
