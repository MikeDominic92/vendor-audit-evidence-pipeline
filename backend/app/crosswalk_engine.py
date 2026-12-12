"""NIST IR 8477 relations from vendor questions to framework controls."""

from __future__ import annotations

from collections import Counter, defaultdict

from .gate import DEFAULT_STATUS
from .text import pct1

IR8477_RELATIONS = ("equal", "subset_of", "superset_of", "intersects_with", "no_relationship")
IR8477_INVERSE = {
    "equal": "equal",
    "subset_of": "superset_of",
    "superset_of": "subset_of",
    "intersects_with": "intersects_with",
    "no_relationship": "no_relationship",
}
_COMPOSITION = {
    ("subset_of", "subset_of"): "subset_of",
    ("subset_of", "no_relationship"): "no_relationship",
    ("superset_of", "superset_of"): "superset_of",
    ("no_relationship", "superset_of"): "no_relationship",
}


def compose_relation(r1: str, r2: str) -> str:
    """Keep only relations guaranteed by both steps through the pivot."""
    for relation in (r1, r2):
        if relation != "unknown" and relation not in IR8477_RELATIONS:
            raise ValueError(f"Unknown IR 8477 relation {relation}")
    if r1 == "equal":
        return r2
    if r2 == "equal":
        return r1
    return _COMPOSITION.get((r1, r2), "unknown")


def _framework(crosswalk_data: dict, framework_id: str) -> dict:
    for framework in crosswalk_data["frameworks"]:
        if framework["id"] == framework_id:
            return framework
    raise KeyError(framework_id)


def framework_readiness(crosswalk_data: dict, review: dict, framework_id: str) -> dict:
    """Score each overlapping edge using the gate decision for its question."""
    framework = _framework(crosswalk_data, framework_id)
    mappings = [m for m in crosswalk_data["mappings"] if m["framework_id"] == framework_id]
    rows_by_qid = {r["question_id"]: r for r in review["rows"]}
    return _readiness(framework, mappings, rows_by_qid, crosswalk_data["edition_bindings"], include_controls=True)


def all_frameworks_readiness(crosswalk_data: dict, review: dict, *, include_controls: bool = False) -> list[dict]:
    """Group edges once, preserving catalog order for both frameworks and controls."""
    mappings = defaultdict(list)
    for edge in crosswalk_data["mappings"]:
        mappings[edge["framework_id"]].append(edge)
    rows_by_qid = {r["question_id"]: r for r in review["rows"]}
    return [
        _readiness(fw, mappings[fw["id"]], rows_by_qid, crosswalk_data["edition_bindings"], include_controls)
        for fw in crosswalk_data["frameworks"]
    ]


def _readiness(
    framework: dict, mappings: list[dict], rows_by_qid: dict[str, dict], bindings: list[dict], include_controls: bool,
) -> dict:
    framework_id = framework["id"]
    relations = Counter(m["relation"] for m in mappings)
    statuses = Counter()
    controls = []
    for edge in mappings:
        row = rows_by_qid.get(edge["question_id"], {})
        status = row.get("status", DEFAULT_STATUS)
        if edge["relation"] != "no_relationship":
            statuses[status] += 1
        if include_controls:
            controls.append({
                **{k: edge[k] for k in ("edge_id", "question_id", "control_ref", "control_title",
                                        "relation", "rationale", "reuse", "note")},
                "status": status,
                "gate_verdict": row.get("gate_verdict"),
                "doc": row.get("doc"),
                "page": row.get("page"),
            })

    overlapping = len(mappings) - relations["no_relationship"]
    points2 = statuses["met"] * 2 + statuses["partial"]
    max2 = overlapping * 2
    result = {
        "framework_id": framework_id,
        **{k: framework[k] for k in ("short_name", "title", "family", "jurisdiction", "licence_ring")},
        "mapped_total": len(mappings),
        "overlapping_count": overlapping,
        "zero_reuse_count": relations["no_relationship"],
        "met": statuses["met"],
        "partial": statuses["partial"],
        "not_met": statuses["not_met"],
        "insufficient": statuses[DEFAULT_STATUS] + statuses["insufficient"],
        "coverage_pct": pct1(points2, max2),
        "coverage_tenths": (points2 * 2000 + max2) // (2 * max2) if max2 else 0,
        "relation_counts": {r: relations[r] for r in IR8477_RELATIONS},
        "binding_alerts": [
            binding for binding in bindings
            if framework_id in (binding["source_framework"], binding["pinned_framework"])
            or framework_id in binding["conflicts_with"]
        ],
    }
    if include_controls:
        result["mapped_controls"] = controls
    return result


def compose_crosswalk(
    crosswalk_data: dict,
    source_framework_id: str,
    target_framework_id: str,
    review: dict | None = None,
    scope: dict | None = None,
) -> dict:
    """Join every source and target control that shares a question, in catalog order."""
    requested = (source_framework_id, target_framework_id)
    for framework_id in requested:
        _framework(crosswalk_data, framework_id)

    rows_by_qid = {r["question_id"]: r for r in review["rows"]} if review else {}
    targets = defaultdict(list)
    for edge in crosswalk_data["mappings"]:
        if edge["framework_id"] == target_framework_id:
            targets[edge["question_id"]].append(edge)

    pairs = []
    for source in crosswalk_data["mappings"]:
        if source["framework_id"] != source_framework_id:
            continue
        qid = source["question_id"]
        inverse = IR8477_INVERSE[source["relation"]]
        for target in targets.get(qid, []):
            pairs.append({
                "question_id": qid,
                "source_control": source["control_ref"],
                "target_control": target["control_ref"],
                "source_to_pivot": inverse,
                "pivot_to_target": target["relation"],
                "composed_relation": compose_relation(inverse, target["relation"]),
                "status": rows_by_qid.get(qid, {}).get("status"),
            })

    program = (scope or {}).get("program")
    warnings = [
        {"code": "R004_EDITION_SUBSTITUTION", "requested_framework": edition, **binding}
        for binding in crosswalk_data["edition_bindings"]
        if binding["source_framework"] in requested or binding["program"] == program
        for edition in binding["conflicts_with"] if edition in requested
    ]
    return {
        "source_framework_id": source_framework_id,
        "target_framework_id": target_framework_id,
        "shared_question_ids": list(dict.fromkeys(pair["question_id"] for pair in pairs)),
        "pairs": pairs,
        "warnings": warnings,
    }
