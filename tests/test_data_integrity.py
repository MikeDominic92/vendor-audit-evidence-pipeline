"""Seed data integrity for the question bank, packets, crosswalks and knowledge cards."""

import json
import re
import sys
from collections import Counter
from datetime import date, timedelta

import pytest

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

    assert generate_seed.SEED == 20261207
    outputs = generate_seed.build_all()
    assert outputs == generate_seed.build_all()
    for rel, content in outputs.items():
        assert (ROOT / rel).read_bytes() == content.encode("utf-8"), rel
    for name in ("frameworks_crosswalk.json", "knowledge_cards.json"):
        assert outputs[f"backend/app/data/{name}"] == outputs[f"frontend/src/data/{name}"]
    golden = [json.loads(line) for line in outputs["golden/cases/vendor_packets_30.jsonl"].splitlines()]
    assert json.loads(outputs["frontend/src/data/vendor_packets.json"]) == golden


@pytest.fixture(scope="module")
def catalog():
    return json.loads((ROOT / "backend/app/data/frameworks_crosswalk.json").read_bytes())


@pytest.fixture(scope="module")
def cards():
    return json.loads((ROOT / "backend/app/data/knowledge_cards.json").read_bytes())


def test_framework_catalog_order_and_licences(catalog):
    families = {
        "NIST & Cryptography": [
            "nist-sp800-53@r5", "nist-csf@2.0", "nist-sp800-171@r3", "nist-sp800-218",
            "nist-sp800-63-4", "nist-sp800-161@r1", "nist-sp800-207", "nist-fips:140-3",
            "nist-ai-rmf@1.0", "nist-ai-600-1", "nist-privacy-framework@1.0",
        ],
        "US Federal & State": [
            "fedramp-rules@2026", "us-cfr:32:170", "us-cfr:45:164", "us-cfr:16:314", "us-cfr:17:229",
            "us-ny-nycrr:23-500", "us-ca-civ",
        ],
        "EU Directives & Regulations": [
            "eu-reg:2016-679", "eu-reg:2022-2554", "eu-dir:2022-2555", "eu-reg:2024-1689", "eu-reg:2024-2847",
        ],
        "Open Standards & Supply Chain": [
            "owasp-asvs@5.0", "owasp-llm-top10@2026", "owasp-agentic@2026", "slsa@1.2", "mitre-atlas", "cis-controls@8.1",
        ],
        "Attestation Pointers": [
            "aicpa-soc2@2017", "iso-42001@2023", "iso-27001@2022", "iso-27701", "iso-22301", "pci-dss@4.0.1",
        ],
    }
    frameworks = catalog["frameworks"]
    assert len(frameworks) == len({f["id"] for f in frameworks}) == 35
    assert [(f["family"], f["id"]) for f in frameworks] == [
        (family, fid) for family, ids in families.items() for fid in ids
    ]
    assert [f["jurisdiction"] for f in frameworks] == ["US"] * 16 + ["US-NY", "US-CA"] + ["EU"] * 5 + ["INT"] * 12
    assert [f["licence_ring"] for f in frameworks] == (
        ["open"] * 16 + ["conditional"] * 2 + ["open"] * 5 + ["conditional-sa"] * 3
        + ["conditional"] * 2 + ["pointers"] * 7
    )
    baseline = {"nist-sp800-53@r5", "nist-csf@2.0", "aicpa-soc2@2017", "iso-42001@2023"}
    for framework in frameworks:
        assert framework["baseline"] is (framework["id"] in baseline)
        assert all(framework[k].strip() for k in ("short_name", "title", "edition", "force", "licence_note"))
        assert framework["source_url"].startswith("https://")
        assert framework["domains"] and set(framework["domains"]) <= DOMAINS


def test_ir_8477_edges_and_coverage(catalog, qmap):
    edges = catalog["mappings"]
    assert len(edges) >= 220
    assert [m["edge_id"] for m in edges] == [f"xw-{i:03d}" for i in range(1, len(edges) + 1)]
    assert len({(m["question_id"], m["framework_id"], m["control_ref"]) for m in edges}) == len(edges)
    assert {m["question_id"] for m in edges} == set(qmap)
    counts = Counter(m["framework_id"] for m in edges)
    assert set(counts) == {f["id"] for f in catalog["frameworks"]}
    assert min(counts.values()) >= 3
    for framework in catalog["frameworks"]:
        mapped = {m["question_id"] for m in edges if m["framework_id"] == framework["id"]}
        assert set(framework["domains"]) == {qmap[qid]["domain"] for qid in mapped}
    assert {m["relation"] for m in edges} == {
        "equal", "subset_of", "superset_of", "intersects_with", "no_relationship",
    }
    assert {m["rationale"] for m in edges} == {"semantic", "functional", "syntactic"}
    assert {m["reuse"] for m in edges} == {"High", "Partial", "Low", "Zero Reuse"}
    for edge in edges:
        assert edge["control_ref"].strip()
        assert 0 < len(edge["control_title"]) <= 75
        assert 0 < len(edge["note"]) <= 140
        assert (edge["relation"] == "no_relationship") == (edge["reuse"] == "Zero Reuse")


def test_commercial_control_references_are_identifiers(catalog):
    identifiers = {
        "aicpa-soc2@2017": r"CC[1-9]",
        "cis-controls@8.1": r"CIS \d+\.\d+",
        "iso-42001@2023": r"(?:A\.|Clause )\d+(?:\.\d+)*",
        "iso-27001@2022": r"A\.\d+\.\d+",
        "iso-27701": r"A\.\d+",
        "iso-22301": r"Clause \d+(?:\.\d+)+",
        "pci-dss@4.0.1": r"Req \d+(?:\.\d+)+",
    }
    assert set(identifiers) == {f["id"] for f in catalog["frameworks"] if f["licence_ring"] == "pointers"}
    for edge in catalog["mappings"]:
        if edge["framework_id"] in identifiers:
            assert re.fullmatch(identifiers[edge["framework_id"]], edge["control_ref"]), edge["edge_id"]


def test_ai_questions_require_independent_annex_evidence(catalog, questions):
    exclusions = set()
    for question in questions:
        if question["domain"] != "AI Model Governance":
            continue
        edges = [m for m in catalog["mappings"] if m["question_id"] == question["id"]]
        annex = {m["control_ref"] for m in edges if m["framework_id"] == "iso-42001@2023" and m["reuse"] != "Zero Reuse"}
        assert annex == set(re.findall(r"A\.[5-9]", question["iso_42001"]))
        soc = [m for m in edges if m["framework_id"] == "aicpa-soc2@2017"]
        assert set(question["soc2_tsc"]) <= {m["control_ref"] for m in soc}
        assert all(m["relation"] == "no_relationship" and m["reuse"] == "Zero Reuse" for m in soc)
        assert all(any(ref in m["note"] for m in soc) for ref in annex)
        exclusions.update(m["control_ref"] for m in soc)
    assert exclusions == {f"CC{n}" for n in range(1, 10)}


def test_edition_bindings(catalog):
    assert [
        (b["binding_id"], b["program"], b["source_framework"], b["pinned_framework"],
         b["conflicts_with"], b["effective_date"])
        for b in catalog["edition_bindings"]
    ] == [
        ("bind-cmmc-800171", "cmmc", "us-cfr:32:170", "nist-sp800-171@r2", ["nist-sp800-171@r3"], "2024-12-16"),
        ("bind-fips-1403", "fedramp", "fedramp-rules@2026", "nist-fips:140-3", ["nist-fips:140-2"], "2026-09-22"),
        ("bind-nydfs-mfa", "nydfs", "us-ny-nycrr:23-500", "us-ny-nycrr:23-500", [], "2025-11-01"),
    ]
    assert all(b["note"].strip() for b in catalog["edition_bindings"])


def test_knowledge_card_review_schedule_and_references(cards, catalog, qmap):
    assert [c["card_id"] for c in cards] == [f"KC-{n:02d}" for n in range(1, 15)]
    assert [c["verification_state"] for c in cards] == ["verified"] * 12 + ["needs_review"] * 2
    expected_questions = [
        [1], [3], [6, 10], [14], [17], [36, 37, 38, 39, 40], [37], [38], [26, 28],
        [22, 23, 24], [31], [1, 6, 13, 14, 17], [8, 21], [2, 4],
    ]
    for card, numbers in zip(cards, expected_questions, strict=True):
        assert card["question_ids"] == [f"VA-{n:02d}" for n in numbers]
        assert set(card["question_ids"]) <= set(qmap)
        mapped = {m["framework_id"] for m in catalog["mappings"] if m["question_id"] in card["question_ids"]}
        assert card["framework_ids"] and set(card["framework_ids"]) <= mapped
        assert card["owner"] in {
            "GRC Engineering Lead", "Third-Party Risk Lead", "AI Governance Lead",
            "Security Architecture Lead", "Privacy & Regulatory Lead",
        }
        assert card["domain"] in DOMAINS | {"Cross-Framework Governance"}
        assert card["tags"] and all(t and t == t.lower() for t in card["tags"])
        assert card["title"] and card["verbatim_anchor"]
        assert 2 <= len(re.findall(r"\.(?: |$)", card["summary"])) <= 4
        assert card["review_cadence_days"] in {30, 90, 180, 365}
        last = date.fromisoformat(card["last_verified"])
        assert date.fromisoformat(card["next_review_due"]) == last + timedelta(days=card["review_cadence_days"])
        if card["card_id"] == "KC-13":
            assert (card["last_verified"], card["review_cadence_days"], card["next_review_due"]) == (
                "2026-06-01", 90, "2026-08-30",
            )
        else:
            assert card["next_review_due"] >= "2026-12-11"


def test_knowledge_card_claims_and_deliberate_edition_conflict(cards, catalog):
    claims = {c["card_id"]: c["rule_claims"] for c in cards}
    allowed = {"sla_scope", "sla_hours", "edition_claim", "program_scope", "claims_soc2_covers_ai_annex"}
    assert all(isinstance(rule, dict) and rule.keys() <= allowed for rule in claims.values())
    assert {cid: (r["sla_scope"], r["sla_hours"]) for cid, r in claims.items() if "sla_scope" in r} == {
        "KC-02": ("access_revocation", 24),
        "KC-04": ("breach_notification", 72),
        "KC-05": ("vuln_remediation", 360),
    }
    assert claims["KC-06"]["claims_soc2_covers_ai_annex"] == []
    assert claims["KC-03"]["edition_claim"] == "nist-fips:140-3"
    assert claims["KC-14"] == {"program_scope": "cmmc", "edition_claim": "nist-sp800-171@r3"}
    conflicts = [
        cid for cid, rule in claims.items() for binding in catalog["edition_bindings"]
        if rule.get("program_scope") == binding["program"] and rule.get("edition_claim") in binding["conflicts_with"]
    ]
    assert conflicts == ["KC-14"]
