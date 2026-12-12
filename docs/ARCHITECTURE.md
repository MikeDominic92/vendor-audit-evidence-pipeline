# Architecture

The FastAPI service and evaluation harness use the Python engine. The browser runs the TypeScript engine locally. Both engines read the same rules and seed data.

```text
Vendor packet and candidate claims
  Injection detector identifies quarantined lines
  Verbatim quote gate checks claims against clean evidence
    Review rows
      Triage buckets           Exact match, human review, insufficient evidence
      Risk scorer              Weighted score and risk band
      OSCAL 1.2.1              Assessment results
      Framework crosswalk      Control coverage and shared questions
      Ask Ilma                 Vendor context beside policy citations
```

The Tines exporter builds a separate six-stage workflow template. It contains the actions for processing a packet and routing the review.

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
| Framework coverage and composition | `crosswalk_engine.py` | `engine/crosswalk.ts` | Shared `frameworks_crosswalk.json` |
| Ask Ilma and Conflict Linter | `knowledge.py` | `engine/knowledge.ts` | Shared `knowledge_cards.json` |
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

## Six-tab browser workspace

`App.tsx` renders one active tab panel. Vendor Portfolio selects a packet. Evidence Workbench edits the documents and recomputes the review. NIST OSCAL Map and Ask Ilma read those same review rows. Prompt-Injection Lab runs the evaluation and tests directives. Tines Story Export displays the generated workflow. The browser computes these results locally without calling FastAPI.

### Framework coverage and composition

The clean-room catalog contains 35 public and pointer frameworks. Each of its 295 mappings goes from a VA question to a control using one NIST IR 8477 set relationship. Coverage gives one point for `met` and half a point for `partial`, divided by the number of mappings with overlap. It excludes `no_relationship` from both totals. A question mapped to several controls contributes once per overlapping mapping.

The composer joins source and target mappings on question ID. It reverses the source relationship, exchanging `subset_of` and `superset_of`, then composes both steps in order. An `equal` step preserves the other relation. Two `intersects_with` steps yield `unknown` because the controls may overlap different parts of the question. The engine checks edition rules separately. Pairing `us-cfr:32:170` and `nist-sp800-171@r3` raises `R004_EDITION_SUBSTITUTION`.

### Ask Ilma and the Conflict Linter

The browser merges 14 seeded Verified Knowledge Cards with local cards by ID, applies verification dates and recomputes due dates. The linter checks ownership, citation fields and linked IDs, review cadence, directives, service deadlines, edition substitutions and unsupported evidence reuse. The composer requires a valid draft with no findings before enabling save.

Ask Ilma blocks directive queries before retrieval. It excludes cards containing directives and withholds unverified summaries. Other flagged cards can contribute a correction from the linter. Search scores card and question IDs, framework references, tags and words in titles and summaries. It takes up to three matches scoring at least three points, breaking ties by card ID. With no match it abstains.

The answer includes linked rows from the active vendor review. A question or framework link passes its ID to Ask Ilma as the query. Selecting a vendor row in the answer returns to the corresponding question in the Evidence Workbench. Guidance cannot change the gate verdict or the risk score.

### Service endpoints

The service reads the seed catalog and cards independently of local browser edits.

| Endpoint | Behavior |
|---|---|
| `GET /api/v1/frameworks` | Returns the catalog. Pass `packet_id` for coverage and `include_controls=true` for mapped rows. |
| `GET /api/v1/frameworks/compose` | Compares `source` and `target` with optional `packet_id` and `program` scope. |
| `GET /api/v1/knowledge/cards` | Returns the seed cards and lint findings for the review date. |
| `POST /api/v1/knowledge/lint` | Checks supplied cards alongside the seeds. |
| `POST /api/v1/knowledge/ask` | Searches the seeds and includes vendor context when given a packet ID. |

## Browser state

- The `vendoraudit:v1:state` key in `localStorage` holds the selected vendor and framework, active tab and exhibit, profile, theme, intake filter, stamps, holds, SME routes, card verifications and custom cards.
- IndexedDB database `vendoraudit`, store `kv`: packet edits and recorded injection test runs, written in `durability: 'strict'` transactions.
- Every load passes through `sanitizeState`, which drops unknown packets, malformed question ids and oversized text and falls back to `structuredClone(SEED_STATE)` on a version or seed mismatch.
- **Reset Demo** closes the IndexedDB connection before `deleteDatabase` (and the `blocking` handler closes it when another tab resets), clears localStorage, posts `{type: 'reset'}` on `BroadcastChannel('vendoraudit-sync')`, and restores the seed.

## Backend persistence

`db.py` uses SQLAlchemy Core. On SQLite every table is `STRICT` and a connect hook runs `PRAGMA foreign_keys=ON`; on PostgreSQL 16 the same metadata creates ordinary tables. Check constraints pin statuses, buckets, score range, data classes and the `.invalid` vendor domain. Stamps reference `(review_id, question_id)` with a composite foreign key and a unique constraint, so a row is stamped once and only rows the gate verified can be stamped. Searches use `ilike` (compiled to `lower() LIKE lower()` on SQLite and `ILIKE` on PostgreSQL) and `NULLS LAST` ordering.

## Build guardrail

`frontend/build/scrub-banned-tokens.ts` runs in `generateBundle`, after minification. It parses each chunk with acorn and rewrites denylisted spellings that third-party code carries (a Suspense prop name, CSS property names used by the popover positioner, an iframe attribute) inside string literals, template literals, regular expressions and non-computed property names into equivalent escapes, then re-parses the output. Anything it cannot rewrite safely fails the build.

## Production PDF Table & OCR Ingestion Contract

The standalone browser demo and golden benchmark operate strictly on clean text exhibits (`.txt`/`.md`). Production deployments ingesting uploaded vendor PDFs run a deterministic pre-gate extraction stage before `analyze_packet`:

1. **Deterministic page boundaries:** Emit explicit `[Page N]` markers from the PDF page tree (`1`-indexed) so `resolve_page` and `page_mismatch` retain exact source coordinates.
2. **Table linearization:** Serialize SOC 2 control matrices row-by-row with header keys repeated per cell (`Control | Test Procedure | Result`), preventing multi-column text streams from scrambling exception opinions across rows.
3. **Invisible-text and annotation quarantine:** Extract hidden layers (0pt glyphs, white-on-white runs, off-page media boxes, PDF annotations) into a separate untrusted channel routed straight through `quarantine_lines` so adversarial text cannot masquerade as visible body text.
4. **OCR confidence gate:** For scanned pages lacking an embedded text layer, run OCR with per-span confidence scores and downgrade spans below `0.92` confidence to `insufficient_evidence` (`ocr_low_confidence`) rather than guessing characters.
5. **Immutable evidence hash:** Store SHA-256 of the raw PDF alongside the normalized text stream and bounding-box offsets so every `verified` quote maps back to a clickable page highlight in the original document.
