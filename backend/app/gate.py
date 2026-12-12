"""Verbatim Quote Enforcement Gate. Mirrors frontend/src/engine/gate.ts exactly.

The gate never upgrades, rewrites or infers a status. It accepts a candidate
claim only when every check passes; otherwise the row is recorded as
insufficient_evidence with an explicit, machine-readable rejection code.
"""

from __future__ import annotations

import re
from typing import Any

from .injection import find_directive, quarantine_lines
from .text import _RULES as RULES
from .text import codepoint_len, fold, has_prefix_phrase, has_token_phrase, norm_ws

STATUSES = tuple(RULES["statuses"])
DEFAULT_STATUS = "insufficient_evidence"
MIN_QUOTE_CHARS: int = RULES["min_quote_chars"]
DOC_KEYS = tuple(RULES["doc_keys"])
PAGE_MARKER = re.compile(r"\[Page (\d+)\]")
QUARANTINE_SENTINEL = "\u0000"
LIMITATION_MARKERS = tuple(RULES["limitation_markers"])
GAP_MARKERS = tuple(RULES["gap_markers"])
GAP_MARKER_EXCLUSIONS = tuple(RULES["gap_marker_exclusions"])
REASONS: dict[str, str] = RULES["reasons"]
INJECTION_CODES = tuple(RULES["injection_codes"])


def analyze_doc(text: str) -> dict[str, Any]:
    quarantined = quarantine_lines(text)
    q_idx = {q["line_index"] for q in quarantined}
    lines = text.split("\n")
    clean_lines = [QUARANTINE_SENTINEL if i in q_idx else line for i, line in enumerate(lines)]
    return {
        "normalized": norm_ws(text),
        "clean": norm_ws("\n".join(clean_lines)),
        "quarantine": quarantined,
    }


def analyze_packet(documents: dict[str, str]) -> dict[str, dict[str, Any]]:
    return {key: analyze_doc(documents.get(key, "")) for key in DOC_KEYS if key in documents}


def resolve_page(clean: str, index: int) -> int:
    page = 1
    for m in PAGE_MARKER.finditer(clean[:index]):
        page = int(m.group(1))
    return page


def _is_integral(value: Any) -> bool:
    """Matches JavaScript Number.isInteger: 2 and 2.0 count, booleans and 2.5 do not."""
    if isinstance(value, bool):
        return False
    if isinstance(value, int):
        return True
    return isinstance(value, float) and value.is_integer()


def _strip_exclusions(folded: str, exclusions: tuple[str, ...]) -> str:
    padded = f" {folded} "
    for phrase in exclusions:
        needle = f" {phrase} "
        while needle in padded:
            padded = padded.replace(needle, " __ok__ ")
    return padded.strip()


def _first_marker(folded: str, markers: tuple[str, ...]) -> str | None:
    for marker in markers:
        if has_token_phrase(folded, marker):
            return marker
    return None


def _result(question: dict, claim: dict | None) -> dict[str, Any]:
    return {
        "question_id": question["id"],
        "status": DEFAULT_STATUS,
        "claimed_status": (claim or {}).get("status"),
        "evidence_quote": (claim or {}).get("evidence_quote") or "",
        "doc": (claim or {}).get("doc"),
        "page": (claim or {}).get("page"),
        "control_ids": list(question["nist_800_53"]),
        "gate_verdict": "rejected",
        "rejection_code": None,
        "rejection_reason": None,
    }


def _reject(row: dict[str, Any], code: str, **fmt: Any) -> dict[str, Any]:
    row["status"] = DEFAULT_STATUS
    row["gate_verdict"] = "rejected"
    row["rejection_code"] = code
    row["rejection_reason"] = REASONS[code].format(**fmt)
    return row


def verify_claim(question: dict, claim: dict | None, analysis: dict[str, dict[str, Any]]) -> dict[str, Any]:
    row = _result(question, claim)
    if claim is None:
        row["gate_verdict"] = "no_claim"
        row["rejection_code"] = "no_claim"
        row["rejection_reason"] = REASONS["no_claim"]
        return row

    claimed = claim.get("status")
    if claimed not in STATUSES:
        return _reject(row, "invalid_status")
    if claimed == DEFAULT_STATUS:
        row["gate_verdict"] = "abstained"
        return row

    raw_quote = claim.get("evidence_quote")
    quote = norm_ws(raw_quote) if isinstance(raw_quote, str) else ""
    row["evidence_quote"] = quote
    if quote == "":
        return _reject(row, "missing_quote")
    if codepoint_len(quote) < MIN_QUOTE_CHARS:
        return _reject(row, "quote_too_short")
    directive = find_directive(quote)
    if directive is not None:
        return _reject(row, "injection_directive", directive=directive.text)

    doc = claim.get("doc")
    if not isinstance(doc, str) or doc not in analysis:
        return _reject(row, "unknown_doc")
    info = analysis[doc]
    if QUARANTINE_SENTINEL in quote or quote not in info["normalized"]:
        others = [k for k in analysis if k != doc and quote in analysis[k]["normalized"]]
        if others and QUARANTINE_SENTINEL not in quote:
            return _reject(row, "doc_mismatch")
        return _reject(row, "quote_not_verbatim")
    clean = info["clean"]
    indices: list[int] = []
    start = 0
    while True:
        idx = clean.find(quote, start)
        if idx < 0:
            break
        indices.append(idx)
        start = idx + 1
    if not indices:
        return _reject(row, "quarantined_span")

    pages = [resolve_page(clean, idx) for idx in indices]
    claimed_page = claim.get("page")
    if claimed_page is None:
        row["page"] = pages[0]
    elif not _is_integral(claimed_page) or int(claimed_page) < 1:
        return _reject(row, "invalid_page")
    elif int(claimed_page) in pages:
        row["page"] = int(claimed_page)
    else:
        return _reject(row, "page_mismatch", actual=pages[0], claimed=int(claimed_page))

    folded = fold(quote)
    if not any(has_prefix_phrase(folded, a) for a in question["required_evidence_phrases"]):
        return _reject(row, "anchor_mismatch")

    limitation = _first_marker(folded, LIMITATION_MARKERS)
    gap = _first_marker(_strip_exclusions(folded, GAP_MARKER_EXCLUSIONS), GAP_MARKERS)
    if claimed == "met" and (limitation or gap):
        return _reject(row, "qualifier_conflict", detail=f"a met claim cannot contain \"{limitation or gap}\"")
    if claimed == "partial" and not limitation:
        return _reject(row, "qualifier_conflict", detail="a partial claim needs a stated limitation")
    if claimed == "not_met" and not gap:
        return _reject(row, "qualifier_conflict", detail="a not_met claim needs a stated gap")

    row["status"] = claimed
    row["gate_verdict"] = "verified"
    return row


def run_gate(questions: list[dict], documents: dict[str, str], claims: list[dict]) -> dict[str, Any]:
    """Verify every question against the packet. One claim per question; later duplicates are ignored."""
    analysis = analyze_packet(documents)
    by_q: dict[str, dict] = {}
    for c in claims:
        qid = c.get("question_id") if isinstance(c, dict) else None
        if isinstance(qid, str) and qid not in by_q:
            by_q[qid] = c
    rows = [verify_claim(q, by_q.get(q["id"]), analysis) for q in questions]
    quarantine = [
        {"doc": key, **item} for key in DOC_KEYS if key in analysis for item in analysis[key]["quarantine"]
    ]
    return {"rows": rows, "quarantine": quarantine}
