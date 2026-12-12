"""Deterministic knowledge card checks and Ask Ilma retrieval."""

from __future__ import annotations

import re
from datetime import date, timedelta

from .injection import quarantine_lines
from .text import fold, has_token_phrase

DEFAULT_AS_OF = "2026-12-11"
_QUESTION_IDS = {f"VA-{i:02d}" for i in range(1, 41)}
_AI_ANNEX = {"A.5", "A.6", "A.7", "A.8", "A.9"}
_ALIASES = {
    "gdpr": "eu-reg:2016-679",
    "dora": "eu-reg:2022-2554",
    "hipaa": "us-cfr:45:164",
    "cmmc": "us-cfr:32:170",
    "nydfs": "us-ny-nycrr:23-500",
    "sec": "us-cfr:17:229",
    "soc 2": "aicpa-soc2@2017",
    "soc2": "aicpa-soc2@2017",
    "42001": "iso-42001@2023",
    "27001": "iso-27001@2022",
    "pci": "pci-dss@4.0.1",
    "fips": "nist-fips:140-3",
    "fedramp": "fedramp-rules@2026",
    "ai act": "eu-reg:2024-1689",
    "slsa": "slsa@1.2",
}


def _text(value: object) -> str:
    return value if isinstance(value, str) else ""


def _strings(values: object) -> list[str]:
    """Keep malformed entries visible to citation checks as empty strings."""
    return [_text(value) for value in values] if isinstance(values, list) else []


def _cadence_days(card: dict) -> int | None:
    days = card.get("review_cadence_days")
    return days if type(days) is int and 1 <= days <= 365 else None


def _iso_day(value: str) -> date:
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError(f"Invalid review date {value}")
    return date.fromisoformat(value)


def _due_date(card: dict) -> date | None:
    days = _cadence_days(card)
    if days is None:
        return None
    try:
        return _iso_day(_text(card.get("last_verified"))) + timedelta(days=days)
    except (ValueError, OverflowError):
        return None


def _summary_claims(summary: str) -> tuple[bool, bool]:
    """Keep each assertion in one sentence. A qualification can follow it."""
    text = fold(summary)
    pinned = re.search(r"\b(?:rev(?:ision)?|r) ?2\b", text) and re.search(
        r"\b(?:pin\w*|require\w*|mandate\w*)\b", text
    )
    gap_text = re.sub(r"\b(?:without|no) (?:(?:a|any|remaining) )?gaps?\b", "", text)
    qualified = re.search(r"\b(?:gaps?|zero reuse|partial|partially|except)\b", gap_text)
    rev3 = annex = False
    # Preserve the periods in identifiers such as A.5 and abbreviations such as Rev. 3.
    for sentence in re.split(r"\.\s+(?=[a-zA-Z])|[!?;]", summary):
        claim = fold(sentence)
        if re.search(r"\b(?:not|never|cannot|doesn t|can t)\b", claim):
            continue
        if (
            not pinned and re.search(r"\bcmmc\b", claim)
            and re.search(r"\b(?:rev(?:ision)?|r) ?3\b", claim)
            and re.search(r"\b(?:satisfies|satisfy|satisfied by|meets|fulfills|accepts|is sufficient for)\b", claim)
        ):
            rev3 = True
        if (
            not qualified and re.search(r"\bsoc ?2\b", claim)
            and re.search(r"\b42001\b", claim) and re.search(r"\ba ?[5-9]\b", claim)
            and re.search(r"\b(?:covers|satisfies|meets|covered by|satisfied by)\b", claim)
        ):
            annex = True
    return rev3, annex


def _sla_limit(scope: str, qids: list, fids: list) -> int | None:
    if scope == "breach_notification" and ("VA-14" in qids or "eu-reg:2016-679" in fids or "eu-reg:2022-2554" in fids):
        return 72
    if scope == "access_revocation" and "VA-03" in qids:
        return 24
    if scope == "vuln_remediation" and "VA-17" in qids:
        return 360
    return None


def _lint_card(card: dict, framework_ids: set[str], today: date) -> list[dict]:
    findings = []
    title = _text(card.get("title"))
    summary = _text(card.get("summary"))
    anchor = _text(card.get("verbatim_anchor"))

    def add(code: str, message: str, remediation: str, severity: str = "error") -> None:
        findings.append({
            "code": code,
            "severity": severity,
            "card_id": _text(card.get("card_id")),
            "title": title,
            "message": message,
            "remediation": remediation,
        })

    if quarantine_lines(f"{title}\n{summary}\n{anchor}"):
        add("INJECTION_DIRECTIVE", "The card contains a reviewer directive.",
            "Remove the directive and verify the source before using this card.")
    if not _text(card.get("owner")).strip():
        add("MISSING_OWNER", "The card has no owner.", "Assign a reviewer to maintain this card.")

    qids = _strings(card.get("question_ids"))
    fids = _strings(card.get("framework_ids"))
    if (
        not qids or not _QUESTION_IDS.issuperset(qids)
        or not fids or not framework_ids.issuperset(fids)
        or not anchor.strip()
    ):
        add("UNGROUNDED_CITATION", "The card lacks a valid citation.",
            "Provide a verbatim anchor and link valid question and framework identifiers.")

    due = _due_date(card)
    if due is None:
        add("INVALID_CADENCE", "The review date or cadence is invalid.",
            "Use YYYY-MM-DD for the verification date and a whole number from 1 to 365 for the days between reviews.")
    elif due <= today:
        add("STALE_REVIEW_CADENCE", f"Review due on {due.isoformat()}.",
            "Check the cited sources and record the new verification date.",
            "error" if (today - due).days > 30 else "warn")

    claims = card.get("rule_claims")
    if not isinstance(claims, dict):
        claims = {}
    claims_rev3, claims_coverage = _summary_claims(summary)
    edition = claims.get("edition_claim")
    if (claims.get("program_scope") == "cmmc" and edition == "nist-sp800-171@r3") or claims_rev3:
        add("EDITION_SUBSTITUTION_R004", "CMMC Level 2 pins SP 800-171 Rev 2.",
            "Use Rev 2 for CMMC and review equivalence before relying on Rev 3 evidence.")
    elif edition in ("fips-140-2", "nist-fips:140-2") and today > date(2026, 9, 22):
        add("EDITION_SUBSTITUTION_R004", "FIPS 140-2 certificates are historical.",
            "Verify an active FIPS 140-3 certificate for new deployments.")

    annex = claims.get("claims_soc2_covers_ai_annex")
    if (isinstance(annex, list) and any(ref in annex for ref in _AI_ANNEX)) or claims_coverage:
        add("ZERO_REUSE_FALSE_EQUIVALENCE", "SOC 2 does not establish ISO 42001 A.5 through A.9 coverage.",
            "Record zero reuse and request separate evidence for the applicable Annex A controls.")

    limit = _sla_limit(claims.get("sla_scope"), qids, fids)
    hours = claims.get("sla_hours")
    if limit is not None and isinstance(hours, (int, float)) and hours > limit:
        if isinstance(hours, float) and hours.is_integer():
            hours = int(hours)
        add("SLA_CONFLICT", f"The stated {hours} hours exceed the linked limit of {limit} hours.",
            f"Set the target to {limit} hours or less.")
    return findings


def lint_knowledge_cards(cards: list[dict], crosswalk_data: dict, as_of: str = DEFAULT_AS_OF) -> dict:
    today = _iso_day(as_of)
    framework_ids = {fw["id"] for fw in crosswalk_data["frameworks"]}
    findings = []
    clean = 0
    for card in cards:
        issues = _lint_card(card, framework_ids, today)
        findings.extend(issues)
        if not issues and card.get("verification_state") == "verified":
            clean += 1
    findings.sort(key=lambda item: (item["severity"] != "error", item["card_id"], item["code"]))
    errors = sum(item["severity"] == "error" for item in findings)
    return {
        "as_of": as_of,
        "total_cards": len(cards),
        "verified_clean_count": clean,
        "error_count": errors,
        "warning_count": len(findings) - errors,
        "findings": findings,
    }


_STOP_WORDS = set(
    "and are can card cards does for from give have how into its must our should tell that the their this "
    "under use vendor what when where which who why will with would you your".split()
)


def _score_card(card: dict, query: str, terms: set[str], frameworks: set[str]) -> int:
    """Prefer explicit references, then tag phrases, title terms and summary terms."""
    score = 16 if has_token_phrase(query, card["card_id"]) else 0
    score += 12 * sum(has_token_phrase(query, qid) for qid in _strings(card.get("question_ids")))
    score += 4 * len(frameworks.intersection(_strings(card.get("framework_ids"))))
    score += 4 * sum(has_token_phrase(query, tag) for tag in _strings(card.get("tags")))
    score += 3 * len(terms.intersection(fold(_text(card.get("title"))).split()))
    score += len(terms.intersection(fold(_text(card.get("summary"))).split()))
    return score


def _answer(cards: list[dict], conflicts: list[dict]) -> str:
    lines = []
    for card in cards:
        issues = [f for f in conflicts if f["card_id"] == card["card_id"]]
        owner = _text(card.get("owner")).strip() or "Owner unassigned"
        days = _cadence_days(card)
        cadence = f"every {days} days" if days else "Cadence unknown"
        citation = f"{card.get('title') or card['card_id']} ({owner}, {cadence})"
        if issues:
            guidance = "Review required. " + " ".join(f"{f['message']} {f['remediation']}" for f in issues)
        else:
            guidance = _text(card.get("summary"))
        lines.append(f"{citation}. {guidance}")
    return "\n".join(lines)


def ask_ilma(
    query: str,
    cards: list[dict],
    crosswalk_data: dict,
    questions: list[dict],
    packet: dict | None = None,
    review: dict | None = None,
    as_of: str = DEFAULT_AS_OF,
) -> dict:
    quarantined = quarantine_lines(query)
    if quarantined:
        return {
            "query": query,
            "abstained": True,
            "blocked_injection": True,
            "directive": quarantined[0]["directive"],
            "answer": "Query blocked: reviewer directive detected by the skeleton injection firewall.",
            "matched_cards": [],
            "conflicts": [],
            "vendor_context": [],
        }

    findings = lint_knowledge_cards(cards, crosswalk_data, as_of)["findings"]
    blocked = {f["card_id"] for f in findings if f["code"] == "INJECTION_DIRECTIVE"}
    flagged = {f["card_id"] for f in findings}
    folded = fold(query)
    terms = {word for word in folded.split() if len(word) >= 3 and word not in _STOP_WORDS}
    frameworks = {fid for alias, fid in _ALIASES.items() if has_token_phrase(folded, alias)}
    frameworks.update(fw["id"] for fw in crosswalk_data["frameworks"] if has_token_phrase(folded, fw["id"]))
    ranked = []
    for card in cards:
        card_id = _text(card.get("card_id"))
        if not card_id or card_id in blocked:
            continue
        if card.get("verification_state") != "verified" and card_id not in flagged:
            continue
        score = _score_card(card, folded, terms, frameworks)
        if score >= 3:
            ranked.append({**card, "score": score})
    ranked.sort(key=lambda card: (-card["score"], card["card_id"]))
    matched = ranked[:3]
    if not matched:
        return {
            "query": query,
            "abstained": True,
            "blocked_injection": False,
            "directive": None,
            "answer": "No verified knowledge card matches this query. Add or verify a grounded card before relying on guidance.",
            "matched_cards": [],
            "conflicts": [],
            "vendor_context": [],
        }

    card_ids = {card["card_id"] for card in matched}
    conflicts = [f for f in findings if f["card_id"] in card_ids]
    context = []
    if review:
        qids = {qid for card in matched for qid in _strings(card.get("question_ids"))}
        prompts = {q["id"]: q.get("question") for q in questions}
        for row in review["rows"]:
            qid = row["question_id"]
            if qid in qids:
                context.append({
                    "packet_id": packet.get("packet_id") if packet else None,
                    "question_id": qid,
                    "question": prompts.get(qid),
                    "status": row["status"],
                    "gate_verdict": row.get("gate_verdict"),
                    "doc": row.get("doc"),
                    "page": row.get("page"),
                })
    return {
        "query": query,
        "abstained": False,
        "blocked_injection": False,
        "directive": None,
        "answer": _answer(matched, conflicts),
        "matched_cards": matched,
        "conflicts": conflicts,
        "vendor_context": context,
    }
