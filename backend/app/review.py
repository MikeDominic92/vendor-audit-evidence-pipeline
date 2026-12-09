"""Packet review pipeline: gate -> scorer -> 3-bucket triage. Mirrors frontend/src/engine/review.ts."""

from __future__ import annotations

from typing import Any

from .gate import INJECTION_CODES, run_gate
from .scorer import bucket_for, score


def review_packet(questions: list[dict], documents: dict[str, str], claims: list[dict], data_class: str) -> dict[str, Any]:
    gate = run_gate(questions, documents, claims)
    rows = gate["rows"]
    for row in rows:
        row["bucket"] = bucket_for(row["status"])
    statuses = {r["question_id"]: r["status"] for r in rows}
    risk = score(questions, statuses, data_class)
    buckets = {"exact_match": [], "human_review": [], "insufficient": []}
    for r in rows:
        buckets[r["bucket"]].append(r["question_id"])
    verified = sum(1 for r in rows if r["gate_verdict"] == "verified")
    blocked = sum(1 for r in rows if r["rejection_code"] in INJECTION_CODES)
    rejected = sum(1 for r in rows if r["gate_verdict"] == "rejected")
    return {
        "rows": rows,
        "quarantine": gate["quarantine"],
        "risk": risk,
        "buckets": buckets,
        "verified_quotes": verified,
        "rejected_claims": rejected,
        "injections_blocked": blocked,
        "total_questions": len(questions),
    }
