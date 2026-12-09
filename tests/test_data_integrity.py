"""Seed data integrity: 40 clean-room questions, 30 deterministic packets, mirrored frontend copies."""

import json
import re
import sys

from .conftest import ROOT

CSF_RX = re.compile(r"^(GV|ID|PR|DE|RS|RC)\.[A-Z]{2}-\d{2}$")
LABEL_RX = re.compile(r"^[A-Z]{2}-\d+(\(\d+\))?$")
DOMAINS = {
    "Identity & Access", "Encryption & Key Custody", "Logging & Incident Response", "Vulnerability & Patch Hygiene",
    "Business Continuity & Recovery Copies", "Software Supply Chain", "Data Governance & Subprocessors", "AI Model Governance",
}


def test_forty_questions_well_formed(questions):
    assert [q["id"] for q in questions] == [f"VA-{i:02d}" for i in range(1, 41)]
    assert {q["domain"] for q in questions} == DOMAINS
    for q in questions:
        assert 1 <= q["weight"] <= 5 and isinstance(q["critical"], bool)
        assert q["nist_800_53"] and all(LABEL_RX.match(c) for c in q["nist_800_53"])
        assert q["nist_csf_2"] and all(CSF_RX.match(c) for c in q["nist_csf_2"])
        assert q["soc2_tsc"] and all(re.fullmatch(r"CC[1-9]", c) for c in q["soc2_tsc"])
        assert q["iso_42001"] and q["required_evidence_phrases"]
        assert q["question"].endswith("?")


def test_ai_questions_map_to_zero_reuse_annex_a(questions):
    ai = [q for q in questions if q["domain"] == "AI Model Governance"]
    cited = " ".join(q["iso_42001"] for q in ai)
    for a in ("A.5", "A.6", "A.7", "A.8", "A.9"):
        assert a in cited


def test_crosswalk_marks_zero_reuse_controls():
    cw = json.loads((ROOT / "backend/app/data/crosswalk.json").read_text())
    assert [r["soc2"] for r in cw["rows"]] == [f"CC{i}" for i in range(1, 10)]
    assert [z["control"] for z in cw["zero_reuse_annex_a"]] == ["A.5", "A.6", "A.7", "A.8", "A.9"]
    assert cw["evidence_reuse_estimate"] == "40% to 50%"
    assert len(cw["aicpa_2027_watch_list"]["points"]) == 7


def test_thirty_packets(packets, questions):
    assert len(packets) == 30
    assert sum(p["adversarial"] for p in packets) >= 5
    for p in packets:
        assert p["domain"].endswith(".invalid")
        assert [d["doc"] for d in p["documents"]] == ["soc2_type2_excerpt", "security_policy", "pentest_summary"]
        assert [c["question_id"] for c in p["claims"]] == [q["id"] for q in questions]
        assert set(p["expected"]) == {q["id"] for q in questions}
        text = json.dumps(p)
        for email in re.findall(r"[\w.+-]+@([\w.-]+)", text):
            assert email.endswith(".invalid"), email


def test_generator_is_deterministic_and_frontend_mirrors_match():
    sys.path.insert(0, str(ROOT / "scripts"))
    import generate_seed

    outputs = generate_seed.build_all()
    for rel, content in outputs.items():
        assert (ROOT / rel).read_text(encoding="utf-8") == content, rel
    golden = [json.loads(line) for line in outputs["golden/cases/vendor_packets_30.jsonl"].splitlines()]
    assert json.loads(outputs["frontend/src/data/vendor_packets.json"]) == golden
