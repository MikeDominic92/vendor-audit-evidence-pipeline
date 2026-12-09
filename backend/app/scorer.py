"""Deterministic risk scorer. Mirrors frontend/src/engine/scorer.ts exactly.

Extraction never assigns risk. The score is a pure function of gate-verified
statuses, question weights, critical flags and the vendor's data class.
"""

from __future__ import annotations

from typing import Any

VALUE2 = {"met": 2, "partial": 1, "not_met": 0, "insufficient_evidence": 0}
BANDS = ("Low Risk", "Moderate Risk", "High Risk", "Critical Risk")
BAND_LETTER = {"Low Risk": "A", "Moderate Risk": "B", "High Risk": "C", "Critical Risk": "D"}

# Score thresholds in tenths of a point: (low_at_or_above, moderate_at_or_above, high_at_or_above).
# More sensitive data classes need a higher score to land in the same band.
THRESHOLDS = {
    "restricted": (900, 780, 600),
    "confidential": (850, 700, 500),
    "internal": (800, 650, 450),
    "public": (750, 600, 400),
}
CRITICAL_GAP_STATUSES = ("not_met", "insufficient_evidence")


def critical_floor(gaps: int) -> int:
    """Band floor from critical controls lacking verified evidence: 1 -> Moderate, 2-3 -> High, 4+ -> Critical."""
    if gaps >= 4:
        return 3
    if gaps >= 2:
        return 2
    if gaps == 1:
        return 1
    return 0


def score(questions: list[dict], statuses: dict[str, str], data_class: str) -> dict[str, Any]:
    points2 = 0
    max2 = 0
    critical_gaps: list[str] = []
    for q in questions:
        status = statuses.get(q["id"], "insufficient_evidence")
        if status not in VALUE2:
            status = "insufficient_evidence"
        points2 += q["weight"] * VALUE2[status]
        max2 += q["weight"] * 2
        if q["critical"] and status in CRITICAL_GAP_STATUSES:
            critical_gaps.append(q["id"])
    tenths = (points2 * 2000 + max2) // (2 * max2) if max2 else 0
    low, moderate, high = THRESHOLDS.get(data_class, THRESHOLDS["restricted"])
    if tenths >= low:
        base = 0
    elif tenths >= moderate:
        base = 1
    elif tenths >= high:
        base = 2
    else:
        base = 3
    gaps = len(critical_gaps)
    floor = critical_floor(gaps)
    band_idx = max(base, floor)
    override = None
    if band_idx != base:
        override = f"{gaps} critical control{'s' if gaps != 1 else ''} without verified evidence: band floor {BANDS[floor]}"
    band = BANDS[band_idx]
    return {
        "score_tenths": tenths,
        "score": f"{tenths // 10}.{tenths % 10}",
        "band": band,
        "band_letter": BAND_LETTER[band],
        "base_band": BANDS[base],
        "critical_gaps": critical_gaps,
        "override": override,
        "data_class": data_class if data_class in THRESHOLDS else "restricted",
    }


def bucket_for(status: str) -> str:
    if status == "met":
        return "exact_match"
    if status in ("partial", "not_met"):
        return "human_review"
    return "insufficient"
