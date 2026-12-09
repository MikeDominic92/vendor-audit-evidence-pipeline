"""Flat, import-ready Tines story export. Mirrors frontend/src/engine/tines.ts.

Rules that keep the import clean:
* every action lives in the top-level "agents" array (no embedded substories,
  no Send to Story actions, empty send_to_stories);
* webhook path and page path are seeded placeholders, not live endpoints;
* API hosts are tenant Resources (<<RESOURCE.name>>) so no URL is hard-coded;
* no email addresses anywhere in the document.

Run `uv run python -m backend.app.tines` to rewrite tines/vendor_audit_evidence_pipeline.tines.json.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from .ids import hex32

STORY_NAME = "VendorAuditAI Evidence Pipeline"
STAGES = [
    "Webhook Intake",
    "Claim Extraction",
    "Verbatim Quote Gate",
    "Deterministic Risk Scorer",
    "3-Bucket Router & Review Page",
    "OSCAL 1.2.1 Archive",
]
API = "<<RESOURCE.vendoraudit_api_base>>"
EMAIL_RX = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")


def _agent(kind: str, name: str, description: str, options: dict[str, Any]) -> dict[str, Any]:
    return {
        "type": f"Agents::{kind}",
        "name": name,
        "disabled": False,
        "description": description,
        "guid": hex32(f"agent:{name}"),
        "options": options,
        "reporting": {"time_saved_value": 0, "time_saved_unit": "minutes"},
        "monitoring": {"monitor_all_events": False, "monitor_failures": True, "monitor_no_events_emitted": None},
        "template": {"created_from_template_guid": None, "created_from_template_version": None},
        "width": None,
        "schedule": None,
    }


def _post(name: str, description: str, path: str, payload: dict[str, Any]) -> dict[str, Any]:
    return _agent("HTTPRequestAgent", name, description, {
        "url": f"{API}{path}",
        "content_type": "json",
        "method": "post",
        "payload": payload,
        "headers": {"Authorization": "Bearer <<CREDENTIAL.vendoraudit_api_token>>"},
    })


def _bucket(name: str, value: str) -> dict[str, Any]:
    return _agent("TriggerAgent", name, f"Stage 5: pass rows whose gate bucket is {value}.", {
        "rules": [{"type": "field==value", "value": value, "path": "<<explode_gate_rows.row.bucket>>"}],
    })


def build_story() -> dict[str, Any]:
    page_path = hex32("page:review")
    agents = [
        _agent("WebhookAgent", "Webhook Intake", "Stage 1: receives a vendor evidence packet (three documents and metadata).", {
            "path": hex32("webhook:intake"),
            "secret": "replace-on-import",
            "verbs": "post",
        }),
        _post("Claim Extraction", "Stage 2: candidate claims per question. Extraction proposes statuses and quotes; it never scores.", "/api/v1/extract", {
            "documents": "<<webhook_intake.body.documents>>",
        }),
        _post("Verbatim Quote Gate", "Stage 3: rejects any claim whose quote is not verbatim, sits in a quarantined injection line, or contradicts its status.", "/api/v1/gate", {
            "documents": "<<webhook_intake.body.documents>>",
            "claims": "<<claim_extraction.body.claims>>",
        }),
        _post("Deterministic Risk Scorer", "Stage 4: weighted score and Risk Band from gate-verified statuses only.", "/api/v1/score", {
            "statuses": "<<verbatim_quote_gate.body.statuses>>",
            "data_class": "<<webhook_intake.body.data_class>>",
        }),
        _agent("EventTransformationAgent", "Explode Gate Rows", "Stage 5: one event per questionnaire row for bucket routing.", {
            "mode": "explode",
            "path": "=verbatim_quote_gate.body.rows",
            "to": "row",
        }),
        _bucket("Bucket Exact Match", "exact_match"),
        _bucket("Bucket Human Review", "human_review"),
        _bucket("Bucket Insufficient Evidence", "insufficient"),
        _post("Bulk Approve Exact Matches", "Stage 5: stamp verified exact matches in the review ledger.", "/api/v1/stamps", {
            "review_id": "<<deterministic_risk_scorer.body.review_id>>",
            "question_ids": ["<<explode_gate_rows.row.question_id>>"],
            "approver": "tines-story",
        }),
        _agent("HTTPRequestAgent", "Post to Review Page", "Stage 5: queue cited rows on the human review page.", {
            "url": f"<<RESOURCE.tines_tenant_url>>/pages/{page_path}",
            "content_type": "json",
            "method": "post",
            "payload": {"row": "<<explode_gate_rows.row>>"},
        }),
        _post("Route to SME", "Stage 5: route unanswered rows to the subject matter expert queue.", "/api/v1/sme-routes", {
            "review_id": "<<deterministic_risk_scorer.body.review_id>>",
            "question_id": "<<explode_gate_rows.row.question_id>>",
            "owner": "<<explode_gate_rows.row.domain>> SME",
        }),
        _post("Archive OSCAL 1.2.1 Results", "Stage 6: archive the OSCAL 1.2.1 assessment-results document.", "/api/v1/oscal/archive", {
            "review_id": "<<deterministic_risk_scorer.body.review_id>>",
        }),
    ]
    edges = [(0, 1), (1, 2), (2, 3), (3, 4), (3, 11), (4, 5), (4, 6), (4, 7), (5, 8), (6, 9), (7, 10)]
    layout_points = [(0, 0), (0, 120), (0, 240), (0, 360), (-240, 480), (240, 480), (-420, 600), (-240, 600), (-60, 600), (-420, 720), (-240, 720), (-60, 720)]
    layout = {a["guid"]: [x, y] for a, (x, y) in zip(agents, layout_points, strict=True)}
    return {
        "schema_version": 18,
        "standard_lib_version": 51,
        "action_runtime_version": 13,
        "name": STORY_NAME,
        "description": "Flat six-stage vendor evidence pipeline: " + " -> ".join(STAGES) + ".",
        "guid": hex32("story"),
        "slug": "vendoraudit_evidence_pipeline",
        "agents": agents,
        "diagram_notes": [],
        "links": [{"source": s, "receiver": r} for s, r in edges],
        "diagram_layout": json.dumps(layout, separators=(",", ":")),
        "send_to_story_enabled": False,
        "entry_agent_guid": None,
        "exit_agent_guids": [],
        "exit_agent_guid": None,
        "keep_events_for": 604800,
        "reporting_status": True,
        "send_to_story_access": None,
        "story_locked": False,
        "monitor_failures": True,
        "synchronous_webhooks_enabled": False,
        "send_to_stories": [],
        "form": None,
        "forms": [],
        "pages": [],
        "tags": ["vendor-risk", "grc"],
        "time_saved_unit": "minutes",
        "time_saved_value": 0,
        "exported_at": "2026-12-07T00:00:00Z",
        "icon": ":clipboard:",
        "integrations": [],
    }


def serialize(story: dict[str, Any]) -> str:
    return json.dumps(story, indent=2, ensure_ascii=False) + "\n"


def validate_story(story: Any) -> list[str]:
    errors: list[str] = []
    if not isinstance(story, dict):
        return ["story must be an object"]
    if not isinstance(story.get("schema_version"), int):
        errors.append("schema_version must be an integer")
    agents = story.get("agents")
    if not isinstance(agents, list) or not agents:
        return errors + ["agents must be a non-empty list"]
    guids = set()
    for i, a in enumerate(agents):
        t = a.get("type", "")
        if not t.startswith("Agents::"):
            errors.append(f"agents[{i}]: type must start with Agents::")
        if "SendToStory" in t or "story" in a.get("options", {}) or "nested_story" in a:
            errors.append(f"agents[{i}]: embedded or nested story references are not allowed")
        if not re.fullmatch(r"[0-9a-f]{32}", a.get("guid", "")):
            errors.append(f"agents[{i}]: guid must be 32 lowercase hex chars")
        guids.add(a.get("guid"))
    if len(guids) != len(agents):
        errors.append("agent guids must be unique")
    for i, link in enumerate(story.get("links", [])):
        if not all(isinstance(link.get(k), int) and 0 <= link[k] < len(agents) for k in ("source", "receiver")):
            errors.append(f"links[{i}]: source/receiver must index agents")
    if story.get("send_to_stories"):
        errors.append("send_to_stories must be empty")
    if any(k in story for k in ("nested_stories", "substories", "child_stories")):
        errors.append("nested story keys are not allowed")
    if EMAIL_RX.search(json.dumps(story)):
        errors.append("story contains an email address")
    layout = json.loads(story.get("diagram_layout") or "{}")
    if set(layout) != guids:
        errors.append("diagram_layout must place every agent exactly once")
    return errors


def main() -> int:
    root = Path(__file__).resolve().parents[2]
    out = root / "tines" / "vendor_audit_evidence_pipeline.tines.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(serialize(build_story()), encoding="utf-8")
    print(f"wrote {out.relative_to(root)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
