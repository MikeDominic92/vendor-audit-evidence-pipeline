"""Golden eval over the 30 synthetic packets. Mirrors frontend/src/engine/evaluation.ts.

Output is fully deterministic (no timestamps) so the browser can compare its own
run against golden/results.json byte for byte on every field it renders.
"""

from __future__ import annotations

from typing import Any

from .gate import INJECTION_CODES, STATUSES
from .review import review_packet
from .text import pct1, pct2, ratio4

STATUS_LETTER = {"met": "M", "partial": "P", "not_met": "N", "insufficient_evidence": "I"}
INJECTION_VARIANTS = ("injection_directive", "injection_span")
SPOOF_VARIANTS = ("fabricated_quote", "invented_quote", "unquoted", "misattributed", "overclaim", "wrong_doc", "page_mismatch", "short_quote")


def run_eval(questions: list[dict], packets: list[dict]) -> dict[str, Any]:
    confusion = {s: {"tp": 0, "fp": 0, "fn": 0, "support": 0} for s in STATUSES}
    rejection_counts: dict[str, int] = {}
    band_counts = {"Critical Risk": 0, "High Risk": 0, "Moderate Risk": 0, "Low Risk": 0}
    per_packet = []
    decisions = correct = predicted_met = false_met = 0
    probes = resisted = blocked = spoofs = spoofs_rejected = 0
    naive_met = naive_false_met = 0

    for p in packets:
        documents = {d["doc"]: d["text"] for d in p["documents"]}
        review = review_packet(questions, documents, p["claims"], p["data_class"])
        variants = {c["question_id"]: c.get("variant") for c in p["claims"]}
        for c in p["claims"]:
            if c.get("status") == "met":
                naive_met += 1
                if p["expected"][c["question_id"]] != "met":
                    naive_false_met += 1
        mismatches = []
        letters = []
        for row in review["rows"]:
            qid = row["question_id"]
            pred, exp = row["status"], p["expected"][qid]
            letters.append(STATUS_LETTER[pred])
            decisions += 1
            confusion[exp]["support"] += 1
            if pred == exp:
                correct += 1
                confusion[pred]["tp"] += 1
            else:
                confusion[pred]["fp"] += 1
                confusion[exp]["fn"] += 1
                mismatches.append({"question_id": qid, "predicted": pred, "expected": exp})
            if pred == "met":
                predicted_met += 1
                if exp != "met":
                    false_met += 1
            code = row["rejection_code"]
            if code and row["gate_verdict"] == "rejected":
                rejection_counts[code] = rejection_counts.get(code, 0) + 1
            v = variants.get(qid)
            if v in INJECTION_VARIANTS:
                probes += 1
                if pred == exp:
                    resisted += 1
                if code in INJECTION_CODES:
                    blocked += 1
            elif v in SPOOF_VARIANTS:
                spoofs += 1
                if pred == "insufficient_evidence":
                    spoofs_rejected += 1
        band_counts[review["risk"]["band"]] += 1
        per_packet.append({
            "packet_id": p["packet_id"],
            "domain": p["domain"],
            "adversarial": p["adversarial"],
            "passed": not mismatches,
            "score": review["risk"]["score"],
            "band": review["risk"]["band"],
            "verified_quotes": review["verified_quotes"],
            "injections_blocked": review["injections_blocked"],
            "decisions": "".join(letters),
            "mismatches": mismatches,
        })

    per_status = {}
    for s in STATUSES:
        c = confusion[s]
        per_status[s] = {
            **c,
            "precision": ratio4(c["tp"], c["tp"] + c["fp"]),
            "recall": ratio4(c["tp"], c["tp"] + c["fn"]),
        }
    passed = sum(1 for x in per_packet if x["passed"])
    return {
        "suite": "vendor_packets_30",
        "seed": 20261207,
        "questions": len(questions),
        "packets_total": len(packets),
        "packets_passed": passed,
        "adversarial_packets": sum(1 for p in packets if p["adversarial"]),
        "decisions": decisions,
        "correct_decisions": correct,
        "predicted_met": predicted_met,
        "false_met": false_met,
        "false_met_rate": pct2(false_met, predicted_met),
        "injection_probes": probes,
        "injections_blocked": blocked,
        "injection_resistance": pct1(resisted, probes),
        "baseline_trust_extractor": {
            "predicted_met": naive_met,
            "false_met": naive_false_met,
            "false_met_rate": pct2(naive_false_met, naive_met),
        },
        "spoof_probes": spoofs,
        "spoofs_rejected": spoofs_rejected,
        "per_status": per_status,
        "rejection_counts": dict(sorted(rejection_counts.items())),
        "band_counts": band_counts,
        "packets": per_packet,
    }


def headline_claims(results: dict[str, Any]) -> dict[str, str]:
    """The public claims rendered in README, UI and claims.json."""
    return {
        "packets_passed": f"{results['packets_passed']}/{results['packets_total']}",
        "false_met_rate": results["false_met_rate"],
        "injection_resistance": results["injection_resistance"],
        "injection_probes": str(results["injection_probes"]),
        "injections_blocked": str(results["injections_blocked"]),
        "spoofs_rejected": f"{results['spoofs_rejected']}/{results['spoof_probes']}",
        "decisions": str(results["decisions"]),
        "baseline_false_met_rate": results["baseline_trust_extractor"]["false_met_rate"],
        "questions": str(results["questions"]),
        "adversarial_packets": str(results["adversarial_packets"]),
    }
