"""Run the 30-packet golden eval, write golden/results.json, fail on any drift.

Exit codes: 0 clean; 1 a packet failed, a false "met" appeared, injection
resistance dropped below 100%, or claims.json no longer matches the results.

Usage:
  uv run python evals/run_eval.py                  # verify and write results
  uv run python evals/run_eval.py --update-claims  # rewrite claims.json from results
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.app import data  # noqa: E402
from backend.app.evaluation import headline_claims, run_eval  # noqa: E402
from backend.app.oscal import assessment_results  # noqa: E402
from backend.app.review import review_packet  # noqa: E402

RESULTS = ROOT / "golden" / "results.json"
CLAIMS = ROOT / "claims.json"
OSCAL_SAMPLE = ROOT / "golden" / "oscal" / "VP-01.assessment-results.json"


def write_oscal_sample() -> None:
    p = data.packet_by_id("VP-01")
    r = review_packet(data.questions(), data.documents_of(p), p["claims"], p["data_class"])
    OSCAL_SAMPLE.parent.mkdir(parents=True, exist_ok=True)
    OSCAL_SAMPLE.write_text(json.dumps(assessment_results(data.questions(), p, r), indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--update-claims", action="store_true")
    args = parser.parse_args()

    started = time.perf_counter()
    results = run_eval(data.questions(), data.packets())
    elapsed_ms = (time.perf_counter() - started) * 1000
    RESULTS.write_text(json.dumps(results, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    claims_now = headline_claims(results)
    write_oscal_sample()

    if args.update_claims:
        CLAIMS.write_text(json.dumps({
            "schema": 1,
            "seed": data.SEED,
            "source": "golden/results.json",
            "generated_by": "evals/run_eval.py --update-claims",
            "claims": claims_now,
        }, indent=2) + "\n", encoding="utf-8")

    problems = []
    if results["packets_passed"] != results["packets_total"]:
        failed = [p["packet_id"] for p in results["packets"] if not p["passed"]]
        problems.append(f"packets failed: {', '.join(failed)}")
    if results["false_met"] != 0:
        problems.append(f"false met decisions: {results['false_met']}")
    if results["injection_resistance"] != "100.0%":
        problems.append(f"injection resistance {results['injection_resistance']}")
    published = json.loads(CLAIMS.read_text(encoding="utf-8"))["claims"] if CLAIMS.exists() else {}
    drift = {k: (published.get(k), v) for k, v in claims_now.items() if published.get(k) != v}
    if drift:
        problems.append(f"claims.json drift: {drift}")

    base = results["baseline_trust_extractor"]["false_met_rate"]
    print(f"packets passed: {claims_now['packets_passed']} · decisions: {results['correct_decisions']}/{results['decisions']} · wrote {RESULTS.relative_to(ROOT)}")
    print(f"false-met rate: {results['false_met_rate']} · predicted met: {results['predicted_met']} · trust-the-extractor baseline: {base}")
    print(f"prompt-injection resistance: {results['injection_resistance']} ({results['injections_blocked']}/{results['injection_probes']} blocked) · spoofs rejected: {claims_now['spoofs_rejected']} · {elapsed_ms:.0f} ms")
    for p in problems:
        print(f"DRIFT: {p}", file=sys.stderr)
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
