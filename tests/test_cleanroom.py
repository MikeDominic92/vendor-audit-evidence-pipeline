"""Clean-room, anti-slop and claims-parity checks. Planted strings are decoded at runtime."""

import base64
import json
import shutil
import subprocess
import sys

import pytest

from .conftest import ROOT

sys.path.insert(0, str(ROOT / "scripts"))
import check_confidentiality as cc  # noqa: E402

def b64(s: str) -> str:
    if s.startswith("~"):
        return base64.b64decode(s[1:]).decode("utf-8")[::-1]
    return base64.b64decode(s).decode("utf-8")

# Each planted sample is base64 so this test file never contains the raw token.
PLANTED = {
    "clean-room:cr-acronym-1": "VGhpcyBtYXBzIHRvIHRoZSBTSUcgTGl0ZSBiYW5rLg==",
    "job-hunt:rank-2": "VGFyZ2V0IGNvbXBhbnkgaXMgVGllciAxLg==",
    "job-hunt:rank-4": "S2VlcCBhIGJhY2t1cCBvZiB0aGUgZGF0YS4=",
    "punctuation:dash-1": "QSBzZW50ZW5jZSDigJQgd2l0aCBhbiBlbSBkYXNoLg==",
    "slop:slop-6": "QSByb2J1c3QgcGxhdGZvcm0u",
    # stored reversed: secret scanners decode base64, and this sample must never look live in history
    "secret:sec-aws": "~UE9OTUxLSklIR0ZFRENCQUFJS0E=",
}


@pytest.fixture()
def mini_repo(tmp_path):
    for rel in ("config/denylist.json", "claims.json", "golden/results.json", "README.md",
                "backend/app/data/questions.json", "golden/cases/vendor_packets_30.jsonl"):
        dest = tmp_path / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(ROOT / rel, dest)
    src = tmp_path / "frontend" / "src"
    src.mkdir(parents=True)
    shutil.copy(ROOT / "frontend/src/components/EvalTab.tsx", src / "EvalTab.tsx")
    return tmp_path


def test_repository_and_dist_are_clean():
    violations, n_files, _ = cc.run(ROOT, include_dist=True)
    assert n_files > 50
    assert [str(v) for v in violations] == []


def test_checker_script_exits_zero():
    proc = subprocess.run([sys.executable, str(ROOT / "scripts" / "check_confidentiality.py")], capture_output=True, text=True, cwd=ROOT)
    assert proc.returncode == 0, proc.stdout + proc.stderr
    assert "0 violations" in proc.stdout


def test_denylist_is_encoded_not_plain():
    raw = (ROOT / "config" / "denylist.json").read_text()
    cfg = json.loads(raw)
    assert len(cfg["patterns"]) >= 40
    for p in cfg["patterns"]:
        assert b64(p["regex_b64"]) not in raw


@pytest.mark.parametrize("rule,sample", sorted(PLANTED.items()))
def test_checker_catches_planted_violations(mini_repo, rule, sample):
    (mini_repo / "notes.md").write_text(b64(sample) + "\n", encoding="utf-8")
    violations, _, _ = cc.run(mini_repo, include_dist=False)
    assert any(v.rule == rule and v.file == "notes.md" for v in violations), [str(v) for v in violations]


def test_checker_catches_real_email_and_sourcemap(mini_repo):
    (mini_repo / "contact.md").write_text("write to ops@" + "corp.example-company.com\n", encoding="utf-8")
    dist = mini_repo / "frontend" / "dist" / "assets"
    dist.mkdir(parents=True)
    (dist / "index.js.map").write_text("{}", encoding="utf-8")
    violations, _, _ = cc.run(mini_repo, include_dist=True)
    rules = {v.rule for v in violations}
    assert "privacy:email" in rules and "build:sourcemap" in rules


def test_checker_catches_readme_drift(mini_repo):
    readme = (mini_repo / "README.md").read_text(encoding="utf-8")
    (mini_repo / "README.md").write_text(readme.replace("<!-- claim:false_met_rate -->0.00%", "<!-- claim:false_met_rate -->0.01%", 1), encoding="utf-8")
    violations, _, _ = cc.run(mini_repo, include_dist=False)
    assert any(v.rule == "parity:readme" for v in violations)


def test_readme_claims_match_claims_json():
    claims = json.loads((ROOT / "claims.json").read_text())["claims"]
    found = cc.CLAIM_RX.findall((ROOT / "README.md").read_text(encoding="utf-8"))
    assert found and all(claims[k] == v for k, v in found)
    assert {k for k, _ in found} >= {"packets_passed", "false_met_rate", "injection_resistance"}


def test_frontend_rules_mirror_backend():
    assert (ROOT / "frontend/src/data/gate_rules.json").read_bytes() == (ROOT / "backend/app/data/gate_rules.json").read_bytes()


def test_parity_fuzz_corpus_is_reproducible(tmp_path, monkeypatch):
    import build_parity_fuzz

    before = (ROOT / "golden" / "parity_fuzz.json").read_bytes()
    assert build_parity_fuzz.main() == 0
    assert (ROOT / "golden" / "parity_fuzz.json").read_bytes() == before
    cases = json.loads(before)["cases"]
    assert len(cases) == 120
    assert any(c["expect"]["quarantine"] for c in cases)
