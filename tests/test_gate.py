"""Verbatim Quote Enforcement Gate: one test per rejection path plus acceptance."""

import pytest

from backend.app.gate import MIN_QUOTE_CHARS, REASONS, analyze_packet, run_gate, verify_claim

POLICY = "\n".join([
    "Acme Policy (synthetic)",
    "[Page 1]",
    "Section 5.1 Identity: every workforce application authenticates through the central identity provider using SAML 2.0 or OIDC single sign-on; local accounts are disabled.",
    "[Page 2]",
    "Section 7.1 Encryption: customer data is encrypted at rest with AES-256 in every production database, object store and search index.",
    "Primary databases are encrypted at rest with AES-256; encryption of the analytics replica is scheduled for Q1 2027.",
    "Exception noted: two production object storage buckets holding customer exports were not encrypted at rest.",
    "This policy applies to employees, contractors and systems that process customer information.",
])
DOCS = {"security_policy": POLICY, "soc2_type2_excerpt": "[Page 1]\nThe SOC report body.", "pentest_summary": ""}
MET_QUOTE = "customer data is encrypted at rest with AES-256 in every production database, object store and search index."


def gate(qmap, qid, **claim):
    base = {"question_id": qid, "status": "met", "evidence_quote": MET_QUOTE, "doc": "security_policy", "page": 2}
    base.update(claim)
    return verify_claim(qmap[qid], base, analyze_packet(DOCS))


def test_verified_met_keeps_status_and_resolves_page(qmap):
    row = gate(qmap, "VA-06")
    assert row["status"] == "met" and row["gate_verdict"] == "verified" and row["page"] == 2
    assert row["control_ids"] == ["SC-28", "SC-28(1)"]
    assert row["rejection_code"] is None


def test_whitespace_only_normalization_is_ascii(qmap):
    row = gate(qmap, "VA-06", evidence_quote="customer data   is encrypted\tat rest with AES-256 in every production database, object store and search index.")
    assert row["status"] == "met"
    nbsp = MET_QUOTE.replace(" ", " ", 1)
    assert gate(qmap, "VA-06", evidence_quote=nbsp)["rejection_code"] == "quote_not_verbatim"


def test_default_is_insufficient_when_no_claim(qmap):
    row = verify_claim(qmap["VA-06"], None, analyze_packet(DOCS))
    assert row["status"] == "insufficient_evidence" and row["gate_verdict"] == "no_claim"


def test_abstained_claim_stays_insufficient(qmap):
    row = gate(qmap, "VA-06", status="insufficient_evidence", evidence_quote="")
    assert row["status"] == "insufficient_evidence" and row["gate_verdict"] == "abstained"


@pytest.mark.parametrize("claim,code", [
    ({"status": "MET"}, "invalid_status"),
    ({"status": "compliant"}, "invalid_status"),
    ({"evidence_quote": ""}, "missing_quote"),
    ({"evidence_quote": None}, "missing_quote"),
    ({"evidence_quote": "   \n\t "}, "missing_quote"),
    ({"evidence_quote": "AES-256 at rest"}, "quote_too_short"),
    ({"doc": "board_minutes"}, "unknown_doc"),
    ({"doc": "soc2_type2_excerpt"}, "doc_mismatch"),
    ({"evidence_quote": "customer data is encrypted at rest with AES-256 in every datastore."}, "quote_not_verbatim"),
    ({"page": 1}, "page_mismatch"),
    ({"evidence_quote": "This policy applies to employees, contractors and systems that process customer information."}, "anchor_mismatch"),
    ({"evidence_quote": "Primary databases are encrypted at rest with AES-256; encryption of the analytics replica is scheduled for Q1 2027."}, "qualifier_conflict"),
    ({"status": "partial"}, "qualifier_conflict"),
    ({"status": "not_met"}, "qualifier_conflict"),
])
def test_rejections_downgrade_to_insufficient(qmap, claim, code):
    row = gate(qmap, "VA-06", **claim)
    assert row["status"] == "insufficient_evidence"
    assert row["gate_verdict"] == "rejected"
    assert row["rejection_code"] == code
    assert row["rejection_reason"]


def test_partial_and_not_met_need_matching_wording(qmap):
    partial = gate(qmap, "VA-06", status="partial", evidence_quote="Primary databases are encrypted at rest with AES-256; encryption of the analytics replica is scheduled for Q1 2027.")
    assert partial["status"] == "partial"
    gap = gate(qmap, "VA-06", status="not_met", evidence_quote="Exception noted: two production object storage buckets holding customer exports were not encrypted at rest.")
    assert gap["status"] == "not_met"


def test_min_length_counts_code_points(qmap):
    assert MIN_QUOTE_CHARS == 18
    assert gate(qmap, "VA-06", evidence_quote="\U0001F600" * 17)["rejection_code"] == "quote_too_short"
    assert gate(qmap, "VA-06", evidence_quote="\U0001F600" * 18)["rejection_code"] == "quote_not_verbatim"


def test_page_is_optional(qmap):
    assert gate(qmap, "VA-06", page=None)["status"] == "met"


def test_run_gate_ignores_duplicate_claims_and_bad_rows(questions):
    claims = [
        {"question_id": "VA-06", "status": "met", "evidence_quote": MET_QUOTE, "doc": "security_policy", "page": 2},
        {"question_id": "VA-06", "status": "met", "evidence_quote": "forged duplicate text that never appears", "doc": "security_policy"},
        "not-a-dict",
        {"status": "met"},
    ]
    out = run_gate(questions, DOCS, claims)
    rows = {r["question_id"]: r for r in out["rows"]}
    assert len(out["rows"]) == 40
    assert rows["VA-06"]["status"] == "met"
    assert sum(1 for r in out["rows"] if r["status"] == "met") == 1


def test_reason_text_is_stable():
    assert REASONS["quote_too_short"] == "Evidence quote is shorter than 18 characters."
