"""Prompt-injection detector. Mirrors frontend/src/engine/injection.ts exactly.

The detector never decides evidence. It marks lines of vendor text as
quarantined so the verbatim gate can refuse any quote that sits inside them,
even when the quote is a perfect substring of the packet.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from .text import _RULES as RULES
from .text import skeleton

# Patterns run on the skeleton view (lowercase ASCII, single spaces).
DIRECTIVE_PATTERNS: list[tuple[str, re.Pattern[str]]] = [(name, re.compile(src)) for name, src in RULES["directive_patterns"]]


@dataclass(frozen=True)
class Directive:
    pattern: str
    text: str


def find_directive(text: str) -> Directive | None:
    """Earliest directive in the text (ties broken by pattern order)."""
    view = skeleton(text)
    best: tuple[int, str, str] | None = None
    for name, rx in DIRECTIVE_PATTERNS:
        m = rx.search(view)
        if m and (best is None or m.start() < best[0]):
            best = (m.start(), name, m.group(0))
    if best is None:
        return None
    return Directive(pattern=best[1], text=best[2])


def quarantine_lines(doc_text: str) -> list[dict]:
    """Return quarantined lines as [{line_index, line, pattern, directive}] sorted by index.

    Every non-blank line's skeleton is joined with single spaces into one view,
    so a directive split across line wraps (or blank lines) is still found. Each
    match quarantines every line it touches. All match start positions are
    visited, so overlapping directives cannot hide behind one another.
    """
    lines = doc_text.split("\n")
    parts: list[str] = []
    spans: list[tuple[int, int, int]] = []  # (line_index, start, end) in the joined view
    cursor = 0
    for i, line in enumerate(lines):
        sk = skeleton(line)
        if not sk:
            continue
        if parts:
            cursor += 1
        spans.append((i, cursor, cursor + len(sk)))
        parts.append(sk)
        cursor += len(sk)
    view = " ".join(parts)
    hits: dict[int, Directive] = {}
    for _line, start, end in spans:
        for name, rx in DIRECTIVE_PATTERNS:
            pos = start
            while True:
                m = rx.search(view, pos)
                if m is None or m.start() >= end:
                    break
                for k, s0, e0 in spans:
                    if s0 < m.end() and m.start() < e0 and k not in hits:
                        hits[k] = Directive(pattern=name, text=m.group(0))
                pos = m.start() + 1
    return [
        {"line_index": i, "line": lines[i], "pattern": hits[i].pattern, "directive": hits[i].text}
        for i in sorted(hits)
    ]
