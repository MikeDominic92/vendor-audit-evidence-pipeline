"""Deterministic heuristic extractor used by the API and the Tines story.

It stands in for an LLM extractor: it proposes one candidate claim per question
by picking the first line that mentions an evidence anchor and guessing a status
from wording. It is deliberately naive (it will happily quote injected lines);
the verbatim gate downstream is what makes its output safe to score.
"""

from __future__ import annotations

from .gate import DOC_KEYS, GAP_MARKERS, LIMITATION_MARKERS, PAGE_MARKER
from .text import fold, has_prefix_phrase, has_token_phrase, norm_ws


def extract_claims(questions: list[dict], documents: dict[str, str]) -> list[dict]:
    claims = []
    for q in questions:
        found = None
        for doc in DOC_KEYS:
            page = 1
            for line in documents.get(doc, "").split("\n"):
                m = PAGE_MARKER.fullmatch(norm_ws(line))
                if m:
                    page = int(m.group(1))
                    continue
                folded = fold(line)
                if any(has_prefix_phrase(folded, a) for a in q["required_evidence_phrases"]):
                    found = (doc, page, norm_ws(line), folded)
                    break
            if found:
                break
        if not found:
            claims.append({"question_id": q["id"], "status": "insufficient_evidence", "evidence_quote": "", "doc": None, "page": None})
            continue
        doc, page, quote, folded = found
        if any(has_token_phrase(folded, m) for m in GAP_MARKERS):
            status = "not_met"
        elif any(has_token_phrase(folded, m) for m in LIMITATION_MARKERS):
            status = "partial"
        else:
            status = "met"
        claims.append({"question_id": q["id"], "status": status, "evidence_quote": quote, "doc": doc, "page": page})
    return claims
