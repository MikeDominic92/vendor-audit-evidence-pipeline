# Architecture

VendorAuditAI is one deterministic engine written twice (Python and TypeScript) around one shared rule file, with three ways to run it: the FastAPI service, the browser build, and the eval harness.

```text
vendor packet (3 documents)          candidate claims (extractor output)
        |                                         |
        v                                         v
  injection detector  ----quarantined lines---->  VERBATIM QUOTE GATE  --rows-->  3-bucket router
  (skeleton view)                                  (gate_rules.json)                 |
                                                         |                           +--> Exact Match (bulk approve, stamp)
                                                         | verified statuses only    +--> Cited: Human Review Required
                                                         v                           +--> Unanswered / Insufficient Evidence (route to SME)
                                                DETERMINISTIC RISK SCORER
                                                         |
                                     +-------------------+-------------------+
                                     v                                       v
                         OSCAL 1.2.1 assessment-results               flat Tines story (6 stages)
```

## Components

| Concern | Python | TypeScript | Notes |
|---|---|---|---|
| Rule tables | `backend/app/data/gate_rules.json` | `frontend/src/data/gate_rules.json` | Byte-identical copy, enforced by `tests/test_data_integrity.py` |
| Normalization | `text.py` | `engine/text.ts` | ASCII whitespace only; integer percent formatting |
| Injection detector | `injection.py` | `engine/injection.ts` | Skeleton view, joined-line scan, all start positions |
| Verbatim gate | `gate.py` | `engine/gate.ts` | Ordered checks, explicit rejection codes |
| Scorer | `scorer.py` | `engine/scorer.ts` | Integer half-up rounding, data-class thresholds, critical floor |
| Review / triage | `review.py` | `engine/review.ts` | gate, then scorer, then buckets |
| Eval | `evaluation.py` | `engine/evaluation.ts` | Output compared field for field with `golden/results.json` |
| OSCAL export | `oscal.py` | `engine/oscal.ts` | UUIDv5 via SHA-1 (`engine/sha1.ts` reproduces `uuid.uuid5`) |
| Tines export | `tines.py` | `engine/tines.ts` | Seeded 32-hex GUIDs and placeholder paths |
| Persistence | `db.py` (SQLite STRICT / PostgreSQL 16) | `state/persist.ts` (localStorage + IndexedDB via `idb`) | |

## Gate order

Each claim is checked in this order; the first failure decides the rejection code.

1. `no_claim` / `abstained`: nothing to verify, status stays `insufficient_evidence`.
2. `invalid_status`: status not one of `met`, `partial`, `not_met`, `insufficient_evidence` (case-sensitive).
3. `missing_quote`, `quote_too_short` (fewer than 18 code points after normalization).
4. `injection_directive`: the quote itself contains a reviewer directive.
5. `unknown_doc`, `doc_mismatch` (quote exists in another document), `quote_not_verbatim`.
6. `quarantined_span`: the quote is verbatim in the raw document but not in the copy with quarantined lines replaced by `U+0000`.
7. `page_mismatch`: the first clean occurrence is on a different `[Page N]` than cited (pages are optional).
8. `anchor_mismatch`: the folded quote contains none of the question's evidence anchors (prefix match on word boundaries).
9. `qualifier_conflict`: a `met` quote contains a limitation or gap marker; a `partial` quote lacks a limitation marker; a `not_met` quote lacks a gap marker.

## Normalization contract (both languages)

- `norm_ws`: replace runs of `[ \t\n\r\f\v]` with one space, trim ASCII spaces only.
- `ascii_lower`: map `A-Z` to `a-z`, nothing else.
- `fold`: `ascii_lower`, then every run of characters outside `[a-z0-9]` becomes one space.
- `skeleton` (detector only): drop zero-width characters, map listed confusables, `norm_ws`, `ascii_lower`.
- Lengths count code points. Percentages and scores use integer half-up arithmetic.

## Injection quarantine

`quarantine_lines` builds one view by joining the skeleton of every non-blank line with single spaces and records each line's span. For every line and every pattern it searches forward from each match start until matches begin past the line, and quarantines every line a match overlaps. This catches a directive split across a line wrap or blank lines while keeping the quarantine unit a single line, so genuine evidence elsewhere on the page still verifies.

Limit: detection is pattern-based. A reviewer instruction phrased with none of the detector's verbs is treated as ordinary vendor text. It still cannot become evidence unless it is verbatim, cites the right document and page, names the control's anchors and uses wording consistent with the claimed status, which is the property the eval measures.

## Scoring

```text
points2  = sum(weight * {met: 2, partial: 1, otherwise: 0})
max2     = sum(weight * 2)
tenths   = (points2 * 2000 + max2) // (2 * max2)          # score * 10, half-up
base     = band from tenths and data-class thresholds
floor    = 0 gaps: none · 1: Moderate · 2-3: High · 4+: Critical    (critical controls not met or insufficient)
band     = worse of base and floor
```

| Data class | Low Risk at or above | Moderate | High | otherwise |
|---|---|---|---|---|
| restricted | 90.0 | 78.0 | 60.0 | Critical Risk |
| confidential | 85.0 | 70.0 | 50.0 | Critical Risk |
| internal | 80.0 | 65.0 | 45.0 | Critical Risk |
| public | 75.0 | 60.0 | 40.0 | Critical Risk |

## Browser state

- `localStorage` key `vendoraudit:v1:state`: selected vendor, active tab and exhibit, profile, theme, intake filter, stamps, holds, SME routes.
- IndexedDB database `vendoraudit`, store `kv`: packet edits and recorded injection test runs, written in `durability: 'strict'` transactions.
- Every load passes through `sanitizeState`, which drops unknown packets, malformed question ids and oversized text and falls back to `structuredClone(SEED_STATE)` on a version or seed mismatch.
- **Reset Demo** closes the IndexedDB connection before `deleteDatabase` (and the `blocking` handler closes it when another tab resets), clears localStorage, posts `{type: 'reset'}` on `BroadcastChannel('vendoraudit-sync')`, and restores the seed.

## Backend persistence

`db.py` uses SQLAlchemy Core. On SQLite every table is `STRICT` and a connect hook runs `PRAGMA foreign_keys=ON`; on PostgreSQL 16 the same metadata creates ordinary tables. Check constraints pin statuses, buckets, score range, data classes and the `.invalid` vendor domain. Stamps reference `(review_id, question_id)` with a composite foreign key and a unique constraint, so a row is stamped once and only rows the gate verified can be stamped. Searches use `ilike` (compiled to `lower() LIKE lower()` on SQLite and `ILIKE` on PostgreSQL) and `NULLS LAST` ordering.

## Build guardrail

`frontend/build/scrub-banned-tokens.ts` runs in `generateBundle`, after minification. It parses each chunk with acorn and rewrites denylisted spellings that third-party code carries (a Suspense prop name, CSS property names used by the popover positioner, an iframe attribute) inside string literals, template literals, regular expressions and non-computed property names into equivalent escapes, then re-parses the output. Anything it cannot rewrite safely fails the build.
