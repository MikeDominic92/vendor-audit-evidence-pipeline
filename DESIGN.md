# VendorAuditAI design system

**Archival Folio** puts the vendor's words beside the decision they support. The landing page introduces the review, and the console lets a reviewer follow a claim to its source, edit the evidence and see the score change.

[`tokens.json`](./tokens.json) defines the design roles in W3C Design Tokens Community Group format 2025.10. [`frontend/src/styles.css`](./frontend/src/styles.css) sets the rendered values on `:root` and `[data-theme='dark']`.

## 1. Application shell

* **Landing page (`/`).** The Archival Evidence Folio uses Three.js `0.187.0` to present a vendor packet. Visitors can watch the film at `#pitch` or open the live console. The shell loads the two routes independently. Visiting the landing page leaves the evaluation engine and IndexedDB idle.
* **Workspace (`/console`).** The six-tab console runs the review locally. The sticky sidebar holds the tabs, searchable vendor list, suite results, theme switch and Utilities. The sticky header identifies the vendor, data class and Low Risk threshold alongside Role focus and **Audit Vendor + Injection Test**.
* **Navigation.** Opening the console adds a history entry and scrolls to the top. Back and Forward switch views without reloading the document. Links to `/` or `/index.html` with a `profile`, `tab` or `mode` parameter become `/console` links with the original query before the workspace mounts. A direct link under `/console/` keeps its path.
* **Compact layout.** At 960px and below, six tabs sit below the brand and controls. At 600px and below, they wrap into two rows of three. Escape, a vendor selection or a click on the scrim closes the vendor drawer. Arrow keys move between tabs, and Home and End select the first and last tabs.

## 2. Surfaces

| Surface | Purpose | Treatment |
| --- | --- | --- |
| `.folio-ledger` | Packet selector, score, risk band, verified quotes, false "met" rate and blocked claims | 52px in a single desktop row, with a 34px selector, 8px vertical padding and 1px borders. Statistics wrap on narrower screens. |
| `.card` and `.domain-disclosure` | Group a reader, editor, review queue or domain breakdown | Flat surface, 4px corners, 1px border and no card shadow in either theme |
| `.kpi` | Summarize portfolio or suite results | A label, numeric value, chart or supporting text and a footnote where needed |
| `--inset` | Separate the reader gutter, table headings and editor from the page | Recessed linen or umber fill |
| `.glass-popover` | Utilities menu | 20px blur and 165% saturation, with a solid surface for reduced transparency or increased contrast |

Only the Utilities popover filters the backdrop. The vendor drawer uses a solid panel over a translucent scrim.

## 3. Color

Day uses **Warm Archival Linen**. The **Dark theme** switch selects **Warm Charcoal-Umber** for Night. The table gives the live CSS values. In Day, the sidebar, inset and border use slightly different shades from the reference tokens.

| Role | Day | Night |
| --- | --- | --- |
| Canvas / card | `#F7F4EC` / `#FFFDF8` | `#12100E` / `#1A1715` |
| Sidebar / inset | `#F1ECE1` / `#F3EEE4` | `#161311` / `#151210` |
| Card border | `#DDD4C6` | `#E5DFD2` at 16% opacity |
| Primary / secondary / muted ink | `#1C1714` / `#524A43` / `#635A52` | `#F5F1E8` / `#C2B8AA` / `#A89D8E` |
| Deep Claret Burgundy for links and active tabs | `#881337` | `#FDA4AF` |
| Solid action / hover, both with white text | `#881337` / `#6E0E2C` | `#9F1B3F` / `#B5234C` |
| Focus ring | `#9F1239` | `#FDA4AF` |
| Citation Gold edge / fill | `#B45309` / `#FDECC8` | `#D97706` / `#3A2D14` |
| Emerald for verified evidence | `#047857` on `#ECFDF5` | `#34D399` on `#102E26` |
| Warning | `#92400E` on `#FFFBEB` | `#FCD34D` on `#352815` |
| Crimson for quarantine and errors | `#B91C1C` on `#FEF2F2` | `#FCA5A5` on `#3B171B` |

A met citation uses a 2px gold underline. Partial and unmet citations use a claret underline. A focused quote gets a separate outline so the reviewer can follow the jump without losing the status cue. Normal text requires at least 4.5:1 contrast.

### Risk and evidence charts

Pair each band or bucket with a text label and value. The chart fills and dots use these colors.

| Risk band | Evidence bucket | Day | Night |
| --- | --- | --- | --- |
| Critical Risk | Insufficient Evidence | `#9F1239` | `#FB7185` |
| High Risk | Needs Review | `#B45309` | `#F59E0B` |
| Moderate Risk | | `#0F766E` | `#2DD4BF` |
| Low Risk | Exact Match | `#047857` | `#34D399` |

## 4. Typography

Exactly three self-hosted `@fontsource` families. No CDN, no other families.

| Family | Use | Rules |
| --- | --- | --- |
| Work Sans Variable | All UI, page titles, tables, controls, body | 15px body, 24px page titles at 600, question text 15px at 500 |
| Libre Caslon Text | Console wordmark and vendor name (700, 18px on desktop) | Only the shipped 400, 400 italic and 700 faces; no synthesized weights |
| Inconsolata Variable | Evidence lines, IDs, control labels, scores, JSON | Never below 14px; `font-variant-numeric: tabular-nums` |

Count pills and captions that need to be smaller than 14px use Work Sans, never Inconsolata.

## 5. Work surfaces

### Landing page and film theater

The **Archival Evidence Folio** introduces the document under review. The **30-second live-software film theater** at `/#pitch` shows an audit, the quarantine and the change in score when a reviewer removes a quote. The poster, WebM and MP4 files and English WebVTT captions share the local `/media/vendor-audit-pitch` filename prefix. Keep the console action available without requiring playback.

### Six workspace tabs at `/console`

1. **Vendor portfolio** (`panel-intake`). Filter the vendor table by risk band or run **Verify All 30 Packets** to time a batch review.
2. **Evidence workbench** (`panel-triage`). The ledger reports the active packet's results. **Inspect** moves focus to quarantined lines. Expand **Domain coverage** for a breakdown. Above 1024px, the sticky reader and editor take 56% of the split and the queue takes 44%. On smaller screens they stack. A quote link focuses its source line. Edits immediately update the ledger and review rows.
3. **35-standard map** (`panel-oscal`). Search 35 clean-room frameworks, inspect publisher and edition details, and compare controls through shared questions using NIST IR 8477 relationships. Review coverage and export OSCAL 1.2.1 assessment results.
4. **Injection lab** (`panel-eval`). Run a probe, inspect rejected claims and compare packet results with the suite's precision, recall and rejection counts.
5. **Workflow export** (`panel-tines`). Select a Tines workflow node to inspect its JSON, then copy or download the complete flat story.
6. **Policy Q&A** (`panel-knowledge`). Ask Ilma searches 14 seeded Verified Knowledge Cards. Each card shows ownership, review dates, a citation and linked IDs. The Conflict Linter links findings to the editor and explains why a draft cannot be saved.

Choosing **Policy Q&A** from a question or framework opens the sixth tab with that ID in the search field and moves focus to the answer. The answer links to cited cards and review rows. Selecting a row returns focus to that question in the workbench. The live region also announces abstentions and blocked queries.

## 6. Motion

* **Landing page.** Keep the folio still when visitors request reduced motion. Film playback starts on request, with controls and captions available in the theater.
* **Console.** Tabs and panels switch in 0ms. Ledger values update immediately. Hover and press feedback takes 120ms. Meter fills take 400ms and the gauge arc uses a 600ms sweep with `cubic-bezier(0.23, 1, 0.32, 1)`.
* **Evidence.** A citation jump draws attention to its target with one 1.2s ring animation. The verified stamp scales from 86% to full size in 260ms.
* **Reduced motion.** `prefers-reduced-motion: reduce` removes CSS animations, transitions and smooth scrolling. Focus outlines, citation underlines and text labels remain visible.

## 7. Accessibility contract

Playwright visits each of the six panels at each viewport in Day (`light`) and Night (`dark`). The report records 18 combinations and 108 panel audits. A separate pass checks touch targets and tab bar width on all 60 mobile panels.

| Viewports in CSS pixels | Checks per panel |
|---|---|
| 320x728, 360x800, 390x844, 412x915, 768x1024 | axe WCAG 2.2 AA, page overflow, DOM denylist and touch target size |
| 1024x768, 1280x800, 1440x900, 1920x1080 | axe WCAG 2.2 AA, page overflow and DOM denylist |

* Zero automated axe violations and zero denylist matches on each panel.
* Zero horizontal overflow at every viewport; wide tables, diagrams and JSON scroll inside focusable regions.
* At 960px and below every visible button, input, select, textarea, link and tab is at least 44x44px.
* Focus ring: 2px focus color with 2px offset on every interactive element.
* Charts carry `role="img"` with a full text alternative or are `aria-hidden` next to the same numbers in text.
* The quarantine callout and every citation `<mark>` are programmatically focusable (`tabIndex={-1}`) for the golden path and quote jumps.

## 8. Stable hooks

The QA suite and parity checks depend on these; keep them when restyling.

`#tab-*`, `[role="tablist"]`, `[role="tab"]`, `.panel`, `data-testid="panel-*"`, `vendor-select`, `profile-select`, `golden-path`, `theme-toggle`, `risk-score`, `risk-band`, `false-met`, `verified-quotes`, `injections-blocked`, `quarantine-banner`, `injection-run-line`, `packet-editor`, `bucket-exact`, `bucket-review`, `bucket-missing`, `.row[data-qid]`, `.quote-jump`, `#mark-VA-XX`, `stamp-VA-XX`, `.stamp`, `.doc-btn`, `bulk-approve`, `payload-box`, `tester-result`, `tester-promoted`, `tester-rejected`, `download-oscal`, `download-tines`, `copy-json`, `utility-popover`, `.glass-popover`, `import-input`, `.serial`, `.rejections li`, `[data-testid^=ps-]`, and every `data-claim` attribute.

Crosswalk tests use `framework-search`, `framework-list`, `framework-detail` and `ir8477-composer`. Card tests use `ask-ilma-VA-01`, `ask-ilma-input`, `ask-ilma-result`, `kcard-KC-01`, `verify-card-KC-13`, `conflict-linter-panel`, `card-composer`, `composer-lint-status` and `save-card-btn`.
