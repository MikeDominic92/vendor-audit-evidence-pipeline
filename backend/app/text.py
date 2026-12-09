"""Text normalization primitives shared byte-for-byte with frontend/src/engine/text.ts.

Every function here has a TypeScript twin with identical semantics. Only ASCII
whitespace and ASCII letters are touched so Python and JavaScript agree even on
exotic Unicode input (Python str.strip() and JS String.trim() both strip Unicode
spaces, and re.IGNORECASE folds characters JS does not, so neither is used).
"""

from __future__ import annotations

import json
import re
from pathlib import Path

ASCII_WS_RUN = re.compile(r"[ \t\n\r\f\v]+")
NON_ALNUM_RUN = re.compile(r"[^a-z0-9]+")

_RULES = json.loads((Path(__file__).resolve().parent / "data" / "gate_rules.json").read_text(encoding="utf-8"))

# Confusable characters that attackers use to dodge directive detection.
# Applied only to the injection detector's skeleton view, never to evidence.
CONFUSABLES: dict[str, str] = _RULES["confusables"]
ZERO_WIDTH: set[str] = set(_RULES["zero_width"])


def norm_ws(text: str) -> str:
    """Collapse runs of ASCII whitespace to one space and trim ASCII spaces."""
    return ASCII_WS_RUN.sub(" ", text).strip(" ")


def ascii_lower(text: str) -> str:
    return "".join(chr(ord(c) + 32) if "A" <= c <= "Z" else c for c in text)


def fold(text: str) -> str:
    """Lowercase ASCII, map every non [a-z0-9] run to one space, trim."""
    return NON_ALNUM_RUN.sub(" ", ascii_lower(text)).strip(" ")


def skeleton(text: str) -> str:
    """Detector view: strip zero-width chars, map confusables, normalize, lowercase."""
    chars = [CONFUSABLES.get(c, c) for c in text if c not in ZERO_WIDTH]
    return ascii_lower(norm_ws("".join(chars)))


def codepoint_len(text: str) -> int:
    return len(text)


def has_prefix_phrase(folded_text: str, phrase: str) -> bool:
    """Anchor match: phrase must start at a word boundary (prefix of a word is fine)."""
    p = fold(phrase)
    return bool(p) and (" " + p) in (" " + folded_text)


def has_token_phrase(folded_text: str, phrase: str) -> bool:
    """Marker match: phrase must align to word boundaries on both sides."""
    p = fold(phrase)
    return bool(p) and (" " + p + " ") in (" " + folded_text + " ")


def ratio_bp(num: int, den: int) -> int:
    """Round-half-up basis points (1/100 of a percent) using integer math only."""
    if den <= 0:
        return 0
    return (num * 10000 * 2 + den) // (2 * den)


def pct2(num: int, den: int) -> str:
    bp = ratio_bp(num, den)
    return f"{bp // 100}.{bp % 100:02d}%"


def pct1(num: int, den: int) -> str:
    if den <= 0:
        return "0.0%"
    tenths = (num * 1000 * 2 + den) // (2 * den)
    return f"{tenths // 10}.{tenths % 10}%"


def ratio4(num: int, den: int) -> str:
    """Four-decimal ratio string (e.g. precision) with integer half-up rounding."""
    if den <= 0:
        return "0.0000"
    v = (num * 10000 * 2 + den) // (2 * den)
    return f"{v // 10000}.{v % 10000:04d}"
