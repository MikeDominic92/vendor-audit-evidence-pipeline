"""30/30 golden eval parity with golden/results.json and claims.json."""

import json
import subprocess
import sys

from backend.app.evaluation import headline_claims, run_eval

from .conftest import ROOT


def test_eval_passes_all_packets(questions, packets):
    r = run_eval(questions, packets)
    assert r["packets_total"] == 30 and r["packets_passed"] == 30
    assert r["decisions"] == 1200 and r["correct_decisions"] == 1200
    assert r["false_met"] == 0 and r["false_met_rate"] == "0.00%"
    assert r["injection_resistance"] == "100.0%"
    assert r["injection_probes"] == r["injections_blocked"] >= 10
    assert r["adversarial_packets"] >= 5
    for s, m in r["per_status"].items():
        assert m["precision"] == "1.0000" and m["recall"] == "1.0000", s


def test_eval_exercises_every_rejection_path(questions, packets):
    codes = set(run_eval(questions, packets)["rejection_counts"])
    assert codes >= {"missing_quote", "quote_too_short", "injection_directive", "doc_mismatch", "quote_not_verbatim",
                     "quarantined_span", "page_mismatch", "anchor_mismatch", "qualifier_conflict"}


def test_baseline_shows_why_the_gate_exists(questions, packets):
    base = run_eval(questions, packets)["baseline_trust_extractor"]
    assert base["false_met"] > 100 and base["false_met_rate"] != "0.00%"


def test_every_status_and_band_is_represented(questions, packets):
    r = run_eval(questions, packets)
    assert all(m["support"] > 0 for m in r["per_status"].values())
    assert all(n > 0 for n in r["band_counts"].values())


def test_results_file_matches_fresh_run(questions, packets):
    on_disk = json.loads((ROOT / "golden" / "results.json").read_text())
    assert on_disk == run_eval(questions, packets)


def test_claims_json_matches_results(questions, packets):
    claims = json.loads((ROOT / "claims.json").read_text())["claims"]
    assert claims == headline_claims(run_eval(questions, packets))


def test_run_eval_script_exits_zero():
    proc = subprocess.run([sys.executable, str(ROOT / "evals" / "run_eval.py")], capture_output=True, text=True, cwd=ROOT)
    assert proc.returncode == 0, proc.stderr
    assert "packets passed: 30/30" in proc.stdout
    assert "false-met rate: 0.00%" in proc.stdout
