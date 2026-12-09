"""Deterministic risk scorer: pure arithmetic, no extraction input."""

import pytest

from backend.app.scorer import THRESHOLDS, bucket_for, critical_floor, score


def all_status(questions, status):
    return {q["id"]: status for q in questions}


def test_perfect_vendor_is_low_risk(questions):
    r = score(questions, all_status(questions, "met"), "restricted")
    assert r["score"] == "100.0" and r["band"] == "Low Risk" and r["band_letter"] == "A" and not r["critical_gaps"]


def test_empty_vendor_is_critical(questions):
    r = score(questions, {}, "public")
    assert r["score"] == "0.0" and r["band"] == "Critical Risk"
    assert len(r["critical_gaps"]) == sum(q["critical"] for q in questions)


def test_partial_counts_half(questions):
    r = score(questions, all_status(questions, "partial"), "public")
    assert r["score"] == "50.0"


def test_unknown_status_scores_as_insufficient(questions):
    a = score(questions, all_status(questions, "met") | {"VA-06": "totally-met"}, "internal")
    b = score(questions, all_status(questions, "met") | {"VA-06": "insufficient_evidence"}, "internal")
    assert a == b


@pytest.mark.parametrize("gaps,floor", [(0, 0), (1, 1), (2, 2), (3, 2), (4, 3), (9, 3)])
def test_critical_floor(gaps, floor):
    assert critical_floor(gaps) == floor


def test_one_critical_gap_floors_at_moderate(questions):
    statuses = all_status(questions, "met") | {"VA-06": "not_met"}
    r = score(questions, statuses, "public")
    assert r["base_band"] == "Low Risk" and r["band"] == "Moderate Risk" and r["override"]


def test_partial_on_critical_is_not_a_gap(questions):
    r = score(questions, all_status(questions, "met") | {"VA-06": "partial"}, "public")
    assert r["critical_gaps"] == []


def test_data_class_tightens_thresholds(questions):
    statuses = all_status(questions, "met")
    for q in questions[30:]:
        statuses[q["id"]] = "partial"
    pub = score(questions, statuses, "public")
    res = score(questions, statuses, "restricted")
    assert pub["score"] == res["score"]
    assert ["Low Risk", "Moderate Risk", "High Risk", "Critical Risk"].index(res["band"]) >= ["Low Risk", "Moderate Risk", "High Risk", "Critical Risk"].index(pub["band"])
    assert THRESHOLDS["restricted"][0] > THRESHOLDS["public"][0]


def test_unknown_data_class_uses_strictest(questions):
    assert score(questions, {}, "mystery")["data_class"] == "restricted"


def test_rounding_is_half_up_integer_math():
    qs = [{"id": "A", "weight": 1, "critical": False}, {"id": "B", "weight": 2, "critical": False}]
    # 1*2 / (2*3) = 33.333 -> 33.3 ; partial on A -> 1/6 = 16.666 -> 16.7
    assert score(qs, {"A": "met"}, "public")["score"] == "33.3"
    assert score(qs, {"A": "partial"}, "public")["score"] == "16.7"
    qs8 = [{"id": "A", "weight": 1, "critical": False}] + [{"id": f"X{i}", "weight": 1, "critical": False} for i in range(7)]
    # 1 partial out of 8 -> 1/16 = 6.25 -> half-up 6.3
    assert score(qs8, {"A": "partial"}, "public")["score"] == "6.3"


def test_buckets():
    assert bucket_for("met") == "exact_match"
    assert bucket_for("partial") == bucket_for("not_met") == "human_review"
    assert bucket_for("insufficient_evidence") == "insufficient"
