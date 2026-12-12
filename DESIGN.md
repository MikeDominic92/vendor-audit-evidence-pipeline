# VendorAuditAI design system

VendorAuditAI organizes vendor review into six tabs. The browser computes risk, framework coverage and policy findings locally. The TypeScript and Python engines share rules and seed data.

Tokens live in [`tokens.json`](./tokens.json) (W3C Design Tokens Community Group format 2025.10). `frontend/src/styles.css` mirrors them as CSS custom properties on `:root` and `[data-theme='dark']`.

## 1. Application shell

* **Desktop layout.** The `.app-shell` grid fills at least `100dvh`. The sidebar stays in view while the workspace scrolls with the document. The sticky header shows the active vendor, domain, data class and Low Risk threshold, service description, Role Focus and **Audit Vendor + Injection Test**.
* **Navigation.** The sidebar places the six tabs between the wordmark and the searchable vendor list. Each tab has an icon, a number and a badge. Arrow keys move between tabs. Home and End select the first and last tabs. The sidebar footer holds the assurance badge, theme toggle and Utilities menu.
* **Compact layout.** At 960px and below the brand and controls sit above a six-column tab bar. At 600px and below the tabs wrap into two rows of three. The vendor list opens in a drawer that closes on Escape, selection or a click on the scrim.

## 2. Surfaces

| Surface | Purpose | Shape |
| --- | --- | --- |
| `.card` | Every content block | 12px radius, 1px border, card shadow (light) or inset rim (dark) |
| `.kpi` | Telemetry cards in the strip above the fold | `.card` with label, value in Inconsolata, visualization, footnote |
| `.inset` | Reader gutter, editor, table heads, JSON wells | Inset color, no shadow |
| `.glass-popover` | Utilities menu only | 20px blur and 165% saturation, solid surface with reduced transparency or increased contrast |

**Optical glass rule.** Only `.glass-popover` uses `backdrop-filter`. The mobile drawer has a solid background and a translucent scrim. Playwright opens Utilities and checks that only the popover filters the backdrop.

## 3. Color

Day uses the default light palette. The **Dark theme** toggle selects Night. See `tokens.json` for the full palette.

| Role | Light | Dark |
| --- | --- | --- |
| Canvas | `#F3F6FA` | `#0B1120` |
| Sidebar | `#FFFFFF` | `#0F172A` |
| Card | `#FFFFFF` + `1px #E2E8F0` | `#131C31` + `1px rgba(148,163,184,0.16)` + `inset 0 1px 0 rgba(255,255,255,0.05)` |
| Inset | `#F8FAFC` | `#0F1729` |
| Ink | `#0F172A` / `#475569` / `#64748B` | `#F1F5F9` / `#94A3B8` / `#8796AE` |
| Accent | `#1E40AF` (hover `#1E3A8A`, focus `#2563EB`, soft `#EFF4FF`) | text `#93C5FD`, focus `#60A5FA`, solid button `#2563EB` with white text |
| Success | `#047857` on `#ECFDF5` | `#34D399` on `#13323C` |
| Warning | `#B45309` on `#FFFBEB` | `#FBBF24` on `#332E2C` |
| Danger | `#B91C1C` on `#FEF2F2` | `#F87171` on `#322234` |

Normal text requires 4.5:1 contrast. Muted `#64748B` reaches 4.76:1 on white and 4.39:1 on the light canvas, so canvas text uses the secondary ink.

### Data visualization palette

Risk bands and evidence buckets are status encodings, always shipped with a text label and count, never color alone. Both sets pass the dataviz validator (lightness band, chroma floor, CVD and normal-vision separation, 3:1 against the surface).

| Band | Light | Dark |
| --- | --- | --- |
| Critical Risk | `#B91C1C` | `#D9365A` |
| High Risk | `#D97706` | `#C2830A` |
| Moderate Risk | `#2553C7` | `#4C82F0` |
| Low Risk | `#059669` | `#14A06F` |

Evidence coverage uses Exact Match emerald, Needs Review amber, Insufficient rose (`#BE123C` light, `#D9365A` dark). The first proposal paired crimson `#DC2626` with amber `#D97706`; the validator measured their normal-vision separation at 14.4 (below the floor of 15), so crimson moved to `#B91C1C`.

## 4. Typography

Exactly three self-hosted `@fontsource` families. No CDN, no other families.

| Family | Use | Rules |
| --- | --- | --- |
| Work Sans Variable | All UI, page titles, tables, controls, body | 15px body, 24px page titles at 600, question text 15px at 500 |
| Libre Caslon Text | `<h1>` wordmark (700, 20px, -0.2px tracking) and the italic tagline | Only the shipped 400, 400 italic and 700 faces; no synthesized weights |
| Inconsolata Variable | Evidence lines, IDs, control labels, scores, JSON | Never below 14px; `font-variant-numeric: tabular-nums` |

Count pills and captions that need to be smaller than 14px use Work Sans, never Inconsolata.

## 5. Work surfaces

1. **Vendor Portfolio** (`panel-intake`) shows the distribution of vendor risk. Selecting a risk band filters the vendor table. **Verify All 30 Packets** runs the timed benchmark.
2. **Evidence Workbench** (`panel-triage`) shows the risk score, evidence coverage, false positives, blocked injections and control domain coverage. The document reader and editor sit beside the triage queue on wide screens. Reviewers can jump from a citation to a highlighted line, approve verified rows or route gaps for review.
3. **NIST OSCAL Map** (`panel-oscal`) shows CSF 2.0 coverage and a searchable directory of 35 clean-room public and pointer frameworks. Selecting a framework updates the coverage, edition, publisher link and mapped controls. Five NIST IR 8477 set relationship filters pair text labels with symbols. The composer shows each shared question and any edition warning. Below it are the question table, OSCAL 1.2.1 viewer and SOC 2 to ISO/IEC 42001 crosswalk.
4. **Prompt-Injection Lab** (`panel-eval`) displays the suite metrics, a console with preset probes, recorded runs, precision and recall by status, rejection counts and results for each packet.
5. **Tines Story Export** (`panel-tines`) draws the workflow from the story agents and links. Selecting a node reveals its JSON. Reviewers can copy or download the full story.
6. **Ask Ilma** (`panel-knowledge`) places a search box above the Verified Knowledge Cards and Conflict Linter. The library starts with 14 cards. Each shows an owner, review dates, a citation and linked IDs. The linter lists findings by severity and links to the editor. Its live status explains why a draft cannot be saved.

Choosing **Ask Ilma** from a question or framework opens the sixth tab with that ID in the search field and moves focus to the answer. A grounded answer links to the cited cards and the vendor's review rows. Choosing a row returns focus to that question in the Evidence Workbench. The answer's live region also announces abstentions and blocked queries.

## 6. Motion

* Tabs and panels switch in 0ms; no panel animation or transition.
* Hover and press feedback 120ms. The risk gauge arc sweeps in 600ms with `cubic-bezier(0.23, 1, 0.32, 1)`.
* The verified badge settles with a short scale-in.
* `prefers-reduced-motion: reduce` removes every animation and transition and scrolls without smoothing.
* CSS uses the individual `translate`, `scale` and `rotate` properties only.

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
