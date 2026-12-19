"""Request parameters and response models for POST /api/v1/analysis."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.analytics import AnalyticsConfig, MissingResponsePolicy
from app.schemas.uploads import ValidationSummary

_DEFAULTS = AnalyticsConfig()


class AnalysisQuery(BaseModel):
    """Query parameters that configure the analysis. Unknown parameters are rejected so a
    misspelt option is an error instead of being silently ignored."""

    model_config = ConfigDict(extra="forbid")

    pass_mark_percent: float = Field(
        default=_DEFAULTS.pass_mark_percent,
        ge=0,
        le=100,
        allow_inf_nan=False,
        description="A student passes at or above this overall percentage.",
    )
    missing_policy: Literal["exclude", "zero"] = Field(
        default=_DEFAULTS.missing_policy.value,
        description=(
            "How to treat a student/question pair that has no row. 'exclude' ignores it; "
            "'zero' counts it as 0 marks (out of the question's highest max_marks). "
            "Rows with empty marks are rejected by CSV validation either way."
        ),
    )
    easy_threshold_percent: float = Field(
        default=_DEFAULTS.easy_threshold_percent,
        ge=0,
        le=100,
        allow_inf_nan=False,
        description="Questions with a success rate at or above this are 'easy'.",
    )
    hard_threshold_percent: float = Field(
        default=_DEFAULTS.hard_threshold_percent,
        ge=0,
        le=100,
        allow_inf_nan=False,
        description="Questions with a success rate below this are 'hard'.",
    )
    min_students: int = Field(
        default=_DEFAULTS.min_students,
        ge=1,
        le=1_000_000,
        description="Fewer students than this: class statistics are flagged, anonymous table withheld.",
    )
    min_responses_per_question: int = Field(
        default=_DEFAULTS.min_responses_per_question,
        ge=1,
        le=1_000_000,
        description="Questions with fewer responses than this are not given a difficulty.",
    )
    min_responses_per_topic: int = Field(
        default=_DEFAULTS.min_responses_per_topic,
        ge=1,
        le=1_000_000,
        description="Topics with fewer responses than this are flagged as insufficient.",
    )

    @model_validator(mode="after")
    def _thresholds_are_ordered(self) -> "AnalysisQuery":
        if self.hard_threshold_percent >= self.easy_threshold_percent:
            raise ValueError("hard_threshold_percent must be lower than easy_threshold_percent.")
        return self

    def to_config(self) -> AnalyticsConfig:
        return AnalyticsConfig(
            pass_mark_percent=self.pass_mark_percent,
            missing_policy=MissingResponsePolicy(self.missing_policy),
            easy_threshold_percent=self.easy_threshold_percent,
            hard_threshold_percent=self.hard_threshold_percent,
            min_students=self.min_students,
            min_responses_per_question=self.min_responses_per_question,
            min_responses_per_topic=self.min_responses_per_topic,
        )


class AnalysisConfigOut(BaseModel):
    """The settings the analysis actually used (defaults filled in)."""

    pass_mark_percent: float
    missing_policy: Literal["exclude", "zero"]
    easy_threshold_percent: float
    hard_threshold_percent: float
    min_students: int
    min_responses_per_question: int
    min_responses_per_topic: int


class DataQualityOut(BaseModel):
    """What the missing-response policy did to the data."""

    missing_policy: Literal["exclude", "zero"]
    n_input_rows: int
    n_students_in_input: int
    n_questions_in_input: int
    n_rows_missing_marks: int = Field(description="Input rows whose marks_obtained was empty.")
    n_absent_pairs: int = Field(description="Student/question pairs with no row at all.")
    n_imputed_rows: int = Field(description="Responses filled in with 0 marks (policy 'zero').")
    n_rows_dropped: int = Field(description="Rows ignored because marks were empty (policy 'exclude').")


class OverallOut(BaseModel):
    percentage: float | None = Field(
        description="Total marks obtained / total marks available, weighted by max_marks."
    )
    total_marks_obtained: float
    total_max_marks: float
    n_responses: int
    n_students: int
    n_questions: int


class StudentsOut(BaseModel):
    n_students: int
    sufficient: bool = Field(description="False when n_students < min_students.")
    min_students: int
    median_percentage: float | None = Field(description="Median of per-student percentages.")
    pass_mark_percent: float
    n_passed: int
    pass_rate_percent: float | None
    highest_percentage: float | None
    lowest_percentage: float | None
    n_tied_highest: int
    n_tied_lowest: int
    note: str | None


class AnonymousStudentOut(BaseModel):
    label: str = Field(description="S01, S02, ... in rank order; unrelated to the student id.")
    rank: int = Field(description="Ties share the lowest rank.")
    percentage: float
    marks_obtained: float
    max_marks: float
    n_responses: int
    passed: bool


class ScoreBandOut(BaseModel):
    band: str
    n_students: int


class AnonymousStudentsOut(BaseModel):
    n_students: int
    sufficient: bool
    note: str | None
    table: list[AnonymousStudentOut]
    distribution: list[ScoreBandOut]


class QuestionOut(BaseModel):
    question_id: str
    topic: str
    n_responses: int
    n_imputed: int
    total_marks_obtained: float
    total_max_marks: float
    success_rate_percent: float
    full_marks_rate_percent: float
    max_marks_varies: bool
    sufficient: bool
    difficulty: Literal["easy", "medium", "hard"] | None = Field(
        description="Null when the question has too few responses to classify."
    )


class DifficultyCountsOut(BaseModel):
    easy: int
    medium: int
    hard: int
    unclassified: int


class TopicOut(BaseModel):
    topic: str
    n_responses: int
    n_imputed: int
    n_students: int
    n_questions: int
    total_marks_obtained: float
    total_max_marks: float
    success_rate_percent: float
    sufficient: bool


class AnalysisResponse(BaseModel):
    """Result of validating and analysing one uploaded CSV."""

    filename: str | None
    validation: ValidationSummary
    config: AnalysisConfigOut
    data_quality: DataQualityOut
    overall: OverallOut
    students: StudentsOut
    anonymous_students: AnonymousStudentsOut
    questions: list[QuestionOut]
    question_difficulty_counts: DifficultyCountsOut
    topics: list[TopicOut]
