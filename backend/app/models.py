"""Pydantic v2 request/response models."""

from __future__ import annotations

from datetime import date
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from .knowledge import DEFAULT_AS_OF

MAX_DOC_CHARS = 200_000
DataClass = Literal["restricted", "confidential", "internal", "public"]


class Documents(BaseModel):
    model_config = ConfigDict(extra="forbid")
    soc2_type2_excerpt: str = Field(default="", max_length=MAX_DOC_CHARS)
    security_policy: str = Field(default="", max_length=MAX_DOC_CHARS)
    pentest_summary: str = Field(default="", max_length=MAX_DOC_CHARS)

    def as_dict(self) -> dict[str, str]:
        return self.model_dump()


class CandidateClaim(BaseModel):
    """Status is a free string on purpose: the gate, not the parser, rejects invalid values."""

    model_config = ConfigDict(extra="ignore")
    question_id: str = Field(max_length=16)
    status: str = Field(max_length=40)
    evidence_quote: str | None = Field(default="", max_length=4000)
    doc: str | None = Field(default=None, max_length=40)
    page: int | None = Field(default=None, ge=0, le=10_000)


class ExtractRequest(BaseModel):
    documents: Documents


class GateRequest(BaseModel):
    documents: Documents
    claims: list[CandidateClaim] = Field(max_length=200)


class ScoreRequest(BaseModel):
    statuses: dict[str, str]
    data_class: DataClass = "restricted"


class ReviewRequest(BaseModel):
    packet_id: str | None = None
    documents: Documents | None = None
    claims: list[CandidateClaim] | None = Field(default=None, max_length=200)
    data_class: DataClass | None = None
    persist: bool = False


class StampRequest(BaseModel):
    review_id: int
    question_ids: list[str] = Field(min_length=1, max_length=40)
    approver: str = Field(default="reviewer", min_length=1, max_length=80)


class SmeRouteRequest(BaseModel):
    review_id: int
    question_id: str
    owner: str = Field(min_length=1, max_length=80)


class ArchiveRequest(BaseModel):
    review_id: int


class Health(BaseModel):
    status: Literal["ok"]
    database: str
    seed: int
    questions: int
    packets: int


JsonDict = dict[str, Any]


class KnowledgeLintRequest(BaseModel):
    """Keep invalid card fields intact so the linter can report each finding."""

    model_config = ConfigDict(extra="forbid")
    card: JsonDict | None = None
    cards: list[JsonDict] = Field(default_factory=list, max_length=200)
    as_of: date = date.fromisoformat(DEFAULT_AS_OF)


class KnowledgeAskRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    query: str = Field(min_length=1, max_length=4000)
    packet_id: str | None = None
    as_of: date = date.fromisoformat(DEFAULT_AS_OF)
