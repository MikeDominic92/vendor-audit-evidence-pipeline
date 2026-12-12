"""OSCAL 1.2.1 assessment-results builder and structural validator.

Mirrors frontend/src/engine/oscal.ts. Group-as names follow the OSCAL JSON
model: repeated items are always plural arrays ("props", "links", "findings",
"observations", "include-controls"), never singular keys borrowed from the XML
element names.
"""

from __future__ import annotations

import re
from typing import Any

from .ids import label_to_oscal_id, uuid5

OSCAL_VERSION = "1.2.1"
TIMESTAMP = "2026-12-07T00:00:00Z"
NS = "https://vendoraudit.invalid/ns/oscal"
UUID_RX = re.compile(r"^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[45][0-9A-Fa-f]{3}-[89ABab][0-9A-Fa-f]{3}-[0-9A-Fa-f]{12}$")
TOKEN_RX = re.compile(r"^[A-Za-z_][A-Za-z0-9_.\-]*$")
DATETIME_RX = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$")


def _prop(name: str, value: str) -> dict[str, str]:
    return {"name": name, "ns": NS, "value": value}


def assessment_results(questions: list[dict], packet: dict, review: dict) -> dict[str, Any]:
    pid = packet["packet_id"]
    rows = {r["question_id"]: r for r in review["rows"]}
    control_ids: list[str] = []
    for q in questions:
        for label in q["nist_800_53"]:
            cid = label_to_oscal_id(label)
            if cid not in control_ids:
                control_ids.append(cid)
    observations = []
    findings = []
    for q in questions:
        r = rows[q["id"]]
        obs_uuid = uuid5(f"{pid}:observation:{q['id']}:{r['status']}:{r['evidence_quote']}")
        if r["gate_verdict"] == "verified":
            desc = f"Verbatim quote verified in {r['doc']} page {r['page']}."
            evidence = [{"description": f"\"{r['evidence_quote']}\" ({r['doc']}, page {r['page']})"}]
        else:
            desc = r["rejection_reason"] or "Extractor reported insufficient evidence."
            evidence = []
        obs: dict[str, Any] = {
            "uuid": obs_uuid,
            "title": f"{q['id']} evidence check",
            "description": desc,
            "props": [_prop("question-id", q["id"]), _prop("gate-verdict", r["gate_verdict"])],
            "methods": ["EXAMINE"],
            "collected": TIMESTAMP,
        }
        if evidence:
            obs["relevant-evidence"] = evidence
        observations.append(obs)
        first = label_to_oscal_id(q["nist_800_53"][0])
        findings.append({
            "uuid": uuid5(f"{pid}:finding:{q['id']}:{r['status']}"),
            "title": f"{q['id']}: {q['question']}",
            "description": f"Gate status {r['status']} for {', '.join(q['nist_800_53'])}.",
            "props": [
                _prop("question-id", q["id"]),
                _prop("status", r["status"]),
                _prop("bucket", r["bucket"]),
            ],
            "target": {
                "type": "objective-id",
                "target-id": f"{first}_obj",
                "status": {"state": "satisfied" if r["status"] == "met" else "not-satisfied"},
            },
            "related-observations": [{"observation-uuid": obs_uuid}],
        })
    risk = review["risk"]
    digest_src = "|".join(f"{r['question_id']}={r['status']}" for r in review["rows"])
    ap_uuid = uuid5("vendoraudit-assessment-plan")
    return {
        "assessment-results": {
            "uuid": uuid5(f"{pid}:assessment-results:{digest_src}"),
            "metadata": {
                "title": f"Vendor security review: {packet['vendor']} ({packet['domain']})",
                "last-modified": TIMESTAMP,
                "version": "1.0.0",
                "oscal-version": OSCAL_VERSION,
                "props": [_prop("packet-id", pid), _prop("synthetic-seed", "20261207")],
            },
            "import-ap": {"href": f"#{ap_uuid}"},
            "results": [{
                "uuid": uuid5(f"{pid}:result:{digest_src}"),
                "title": "Verbatim quote gate and deterministic risk score",
                "description": "Candidate claims were verified against verbatim packet text before scoring. Risk was computed in code from verified statuses only.",
                "start": TIMESTAMP,
                "props": [
                    _prop("risk-band", risk["band"]),
                    _prop("risk-score", risk["score"]),
                    _prop("data-class", risk["data_class"]),
                    _prop("verified-quotes", str(review["verified_quotes"])),
                    _prop("injections-blocked", str(review["injections_blocked"])),
                ],
                "reviewed-controls": {"control-selections": [{"include-controls": [{"control-id": c} for c in control_ids]}]},
                "observations": observations,
                "findings": findings,
            }],
            "back-matter": {
                "resources": [
                    {
                        "uuid": ap_uuid,
                        "title": "VendorAuditAI Deterministic Assessment Plan",
                        "description": "Verbatim quote enforcement and 40-control deterministic vendor security assessment plan (seed 20261207).",
                    }
                ]
            },
        }
    }


def validate_assessment_results(doc: Any) -> list[str]:
    """Structural checks drawn from the OSCAL 1.2.1 assessment-results model. Returns errors."""
    errors: list[str] = []

    def need(obj: Any, key: str, where: str) -> Any:
        if not isinstance(obj, dict) or key not in obj:
            errors.append(f"{where}: missing '{key}'")
            return None
        return obj[key]

    def check_uuid(value: Any, where: str) -> None:
        if not isinstance(value, str) or not UUID_RX.match(value):
            errors.append(f"{where}: invalid uuid {value!r}")

    def check_props(obj: dict, where: str) -> None:
        if "prop" in obj:
            errors.append(f"{where}: singular 'prop' key; OSCAL JSON uses 'props'")
        for i, p in enumerate(obj.get("props", [])):
            if not TOKEN_RX.match(str(p.get("name", ""))) or not str(p.get("value", "")):
                errors.append(f"{where}.props[{i}]: name must be a token and value non-empty")

    ar = need(doc, "assessment-results", "root")
    if not isinstance(ar, dict):
        return errors
    check_uuid(ar.get("uuid"), "assessment-results")
    md = need(ar, "metadata", "assessment-results") or {}
    for key in ("title", "last-modified", "version", "oscal-version"):
        need(md, key, "metadata")
    if md.get("oscal-version") != OSCAL_VERSION:
        errors.append(f"metadata: oscal-version must be {OSCAL_VERSION}")
    if md.get("last-modified") and not DATETIME_RX.match(md["last-modified"]):
        errors.append("metadata: last-modified must be a dateTime with timezone")
    check_props(md, "metadata")
    import_ap = need(ar, "import-ap", "assessment-results") or {}
    ap_href = need(import_ap, "href", "import-ap")
    if isinstance(ap_href, str) and ap_href.startswith("#"):
        ref_id = ap_href[1:]
        check_uuid(ref_id, "import-ap.href")
        resources = ((ar.get("back-matter") or {}).get("resources") or [])
        res_ids = {r.get("uuid") for r in resources if isinstance(r, dict)}
        if ref_id not in res_ids:
            errors.append(f"import-ap: dangling local reference {ap_href!r} not in back-matter.resources")
    results = need(ar, "results", "assessment-results") or []
    if not isinstance(results, list) or not results:
        errors.append("results: must be a non-empty array")
        return errors
    seen: set[str] = set()
    for ri, res in enumerate(results):
        where = f"results[{ri}]"
        for key in ("uuid", "title", "description", "start", "reviewed-controls"):
            need(res, key, where)
        check_uuid(res.get("uuid"), where)
        check_props(res, where)
        sels = (res.get("reviewed-controls") or {}).get("control-selections") or []
        if not sels:
            errors.append(f"{where}: reviewed-controls needs control-selections")
        obs_ids = set()
        for oi, ob in enumerate(res.get("observations", [])):
            ow = f"{where}.observations[{oi}]"
            for key in ("uuid", "description", "methods", "collected"):
                need(ob, key, ow)
            check_uuid(ob.get("uuid"), ow)
            check_props(ob, ow)
            if ob.get("uuid") in seen:
                errors.append(f"{ow}: duplicate uuid")
            seen.add(ob.get("uuid"))
            obs_ids.add(ob.get("uuid"))
            for m in ob.get("methods", []):
                if m not in ("EXAMINE", "INTERVIEW", "TEST", "UNKNOWN"):
                    errors.append(f"{ow}: invalid method {m}")
        for fi, f in enumerate(res.get("findings", [])):
            fw = f"{where}.findings[{fi}]"
            for key in ("uuid", "title", "description", "target"):
                need(f, key, fw)
            check_uuid(f.get("uuid"), fw)
            check_props(f, fw)
            t = f.get("target") or {}
            if t.get("type") not in ("statement-id", "objective-id"):
                errors.append(f"{fw}: target.type must be statement-id or objective-id")
            if (t.get("status") or {}).get("state") not in ("satisfied", "not-satisfied"):
                errors.append(f"{fw}: target.status.state invalid")
            for ro in f.get("related-observations", []):
                if ro.get("observation-uuid") not in obs_ids:
                    errors.append(f"{fw}: related observation not found")
    return errors
