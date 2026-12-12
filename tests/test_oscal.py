"""OSCAL 1.2.1 assessment-results validity."""

import copy
import uuid

import pytest

from backend.app import data
from backend.app.ids import label_to_oscal_id
from backend.app.oscal import assessment_results, validate_assessment_results
from backend.app.review import review_packet


def build(questions, packet):
    r = review_packet(questions, data.documents_of(packet), packet["claims"], packet["data_class"])
    return assessment_results(questions, packet, r), r


@pytest.mark.parametrize("idx", [0, 1, 11, 22])
def test_assessment_results_validate(questions, packets, idx):
    doc, review = build(questions, packets[idx])
    assert validate_assessment_results(doc) == []
    res = doc["assessment-results"]["results"][0]
    assert len(res["findings"]) == 40 and len(res["observations"]) == 40
    satisfied = sum(1 for f in res["findings"] if f["target"]["status"]["state"] == "satisfied")
    assert satisfied == len(review["buckets"]["exact_match"])


def test_uuids_are_rfc4122_v5_and_deterministic(questions, packets):
    a, _ = build(questions, packets[0])
    b, _ = build(questions, packets[0])
    assert a == b
    u = uuid.UUID(a["assessment-results"]["uuid"])
    assert u.version == 5


def test_uses_plural_props_and_catches_singular(questions, packets):
    doc, _ = build(questions, packets[0])
    bad = copy.deepcopy(doc)
    bad["assessment-results"]["metadata"]["prop"] = bad["assessment-results"]["metadata"].pop("props")
    assert any("singular 'prop'" in e for e in validate_assessment_results(bad))


def test_validator_catches_structural_errors(questions, packets):
    doc, _ = build(questions, packets[0])
    for mutate, needle in [
        (lambda d: d["assessment-results"].pop("import-ap"), "import-ap"),
        (lambda d: d["assessment-results"].__setitem__("import-ap", {"href": "#vendoraudit-assessment-plan"}), "invalid uuid"),
        (lambda d: d["assessment-results"].pop("back-matter"), "dangling local reference"),
        (lambda d: d["assessment-results"]["metadata"].__setitem__("oscal-version", "1.0.0"), "oscal-version"),
        (lambda d: d["assessment-results"].__setitem__("uuid", "not-a-uuid"), "invalid uuid"),
        (lambda d: d["assessment-results"]["results"][0]["findings"][0]["target"].__setitem__("type", "control"), "target.type"),
        (lambda d: d["assessment-results"]["results"][0]["observations"][0].__setitem__("methods", ["GUESS"]), "invalid method"),
    ]:
        bad = copy.deepcopy(doc)
        mutate(bad)
        assert any(needle in e for e in validate_assessment_results(bad)), needle


@pytest.mark.parametrize("label,oscal", [("IA-13", "ia-13"), ("IA-2(1)", "ia-2.1"), ("SI-7(15)", "si-7.15"), ("AC-6", "ac-6")])
def test_label_to_oscal_id(label, oscal):
    assert label_to_oscal_id(label) == oscal


def test_every_mapped_control_has_catalog_entry(questions):
    catalog = {c["label"]: c for c in data.controls()["controls"]}
    for q in questions:
        for label in q["nist_800_53"]:
            assert label in catalog, label
            assert catalog[label]["oscal_id"] == label_to_oscal_id(label)
    assert "IA-13" in catalog


def test_committed_oscal_sample_matches_builder(questions, packets):
    import json

    from .conftest import ROOT

    doc, _ = build(questions, packets[0])
    on_disk = (ROOT / "golden" / "oscal" / "VP-01.assessment-results.json").read_text(encoding="utf-8")
    assert on_disk == json.dumps(doc, indent=2, ensure_ascii=False) + "\n"
