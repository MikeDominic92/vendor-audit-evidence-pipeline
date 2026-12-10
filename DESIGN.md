# VendorAuditAI design system

VendorAuditAI is a third-party risk and trust assurance workspace. The interface is a full-viewport B2B SaaS application: a persistent workspace sidebar, a sticky workspace header, and five work surfaces. Every number on screen comes from the clean-room TypeScript engine in `frontend/src/engine/`, which is byte-for-byte parity checked against the Python backend. The design never invents a metric.

Tokens live in [`tokens.json`](./tokens.json) (W3C Design Tokens Community Group format 2025.10). `frontend/src/styles.css` mirrors them as CSS custom properties on `:root` and `[data-theme='dark']`.

## 1. Application shell

```
+-----------------+----------------------------------------------------------+
| Sidebar 260px   | Sticky workspace header 64px                             |
|  brand lockup   |  vendor, domain, data class | role focus | primary CTA   |
|  tablist (5)    +----------------------------------------------------------+
|  vendor search  | Active panel (role="tabpanel", .panel)                   |
|  vendor list    |  page head, KPI strip, work surface                      |
|  assurance      |                                                          |
|  theme, utils   | Honest footer + save status                              |
+-----------------+----------------------------------------------------------+
```

* `.app-shell` is a two-column grid at `min-height: 100dvh`. The sidebar is sticky at full viewport height; the workspace scrolls with the document so browser find, anchors and `scrollIntoView` behave natively.
* **Sidebar.** Shield-check mark, `<h1>` wordmark in Libre Caslon Text 700 at 20px, the `OSCAL 1.2.1 · Clean-Room` workspace pill, and an italic Caslon tagline (the only editorial accent). Below it the vertical `role="tablist"` with the exact IDs `#tab-intake`, `#tab-triage`, `#tab-oscal`, `#tab-eval`, `#tab-tines`, each with icon, number and a live count pill. Then the searchable vendor list (risk dot, `VP-XX`, live score, shield indicator when the packet carried blocked injections). The footer holds the live assurance badge, the theme toggle (`data-testid="theme-toggle"`) and the Utilities popover.
* **Workspace header.** Active vendor, `.invalid` domain, data class pill with its real Low Risk threshold, service description, the Role Focus segmented control (`role="radiogroup"`, synced to `?profile=`), and the primary CTA `Audit Vendor + Injection Test` (`data-testid="golden-path"`).
* **At 960px and below** the sidebar collapses into a compact header: brand on the left, icon buttons (vendor drawer, theme, utilities) on the right, and the tablist becomes a five-column tab bar that is always visible. Every tab and control is at least 44 by 44px. The vendor list opens as a slide-over drawer with a scrim (no blur) and closes on Escape, scrim click, or selection.

## 2. Surfaces

| Surface | Purpose | Shape |
| --- | --- | --- |
| `.card` | Every content block | 12px radius, 1px border, card shadow (light) or inset rim (dark) |
| `.kpi` | Telemetry cards in the strip above the fold | `.card` with label, value in Inconsolata, visualization, footnote |
| `.inset` | Reader gutter, editor, table heads, JSON wells | Inset color, no shadow |
| `.glass-popover` | Utilities menu only | `backdrop-filter: blur(16px)`; solid surface under `prefers-reduced-transparency` |

**Optical glass rule.** `backdrop-filter` exists on exactly one class, `.glass-popover`. Cards, reading panes, the mobile drawer and its scrim are always opaque. The QA suite asserts this.

## 3. Color

Light is the default; dark is a selected palette, not an inversion. Values below are the token roles; see `tokens.json` for every value.

| Role | Light | Dark |
| --- | --- | --- |
| Canvas | `#F3F6FA` | `#0B1120` |
| Sidebar | `#FFFFFF` | `#0F172A` |
| Card | `#FFFFFF` + `1px #E2E8F0` | `#131C31` + `1px rgba(148,163,184,0.16)` + `inset 0 1px 0 rgba(255,255,255,0.05)` |
| Inset | `#F8FAFC` | `#0F1729` |
| Ink | `#0F172A` / `#475569` / `#64748B` | `#F1F5F9` / `#94A3B8` / `#8796AE` |
| Accent | `#1E40AF` (hover `#1E3A8A`, focus `#2563EB`, soft `#EFF4FF`) | text `#60A5FA`, solid button `#2563EB` with white text |
| Success | `#047857` on `#ECFDF5` | `#34D399` on `#13323C` |
| Warning | `#B45309` on `#FFFBEB` | `#FBBF24` on `#332E2C` |
| Danger | `#B91C1C` on `#FEF2F2` | `#F87171` on `#322234` |

Contrast was computed, not eyeballed: every text pair above is at least 4.5:1 (for example muted `#64748B` is 4.76:1 on white and is only placed on white or inset surfaces; it is 4.39:1 on the canvas, so canvas text uses the secondary ink). The banned purple family (`#6366f1`, `#7c3aed`, `#8b5cf6`, `#7c5cff`) and every beige or paper tone are absent.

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

1. **Vendor Portfolio** (`panel-intake`): portfolio KPI strip, Risk Band distribution chart (100% stacked bar plus clickable per-band meters that filter the table), `Verify All 30 Packets` live benchmark with timing, filter pills, and the vendor table with a score meter per row.
2. **Evidence Workbench** (`panel-triage`): four KPI cards above the fold (radial risk gauge, evidence coverage stacked bar, zero hallucination and injection shield, control domain posture), then a 46/54 split. Left: the document reader card (exhibit switcher `.doc-btn`, upload, quarantine callout, line-numbered annotated reader with `<mark id="mark-VA-XX">`) and the live evidence editor (`data-testid="packet-editor"`). Right: the triage queue with filter pills, search, bulk approve, and the three buckets.
3. **NIST OSCAL Map** (`panel-oscal`): six CSF 2.0 function cards with live coverage, searchable SP 800-53 Rev 5 to CSF 2.0 table with live status pills, the syntax-styled OSCAL 1.2.1 assessment-results viewer with Copy and Download, and the SOC 2 to ISO/IEC 42001 crosswalk.
4. **Prompt-Injection Lab** (`panel-eval`): suite KPI strip with `data-claim` parity values, red-team attack console with preset chips, live result telemetry, recorded runs, per-status precision and recall, rejections by cause, and the 30-packet benchmark table.
5. **Tines Story Export** (`panel-tines`): story facts, an interactive flow diagram built from the real story agents and links (HTML node buttons over an SVG layer of Bezier edges), a node inspector showing that agent's JSON, and the full story with Copy and Download.

## 6. Motion

* Tabs and panels switch in 0ms; no panel animation or transition.
* Hover and press feedback 120ms. The risk gauge arc sweeps in 600ms with `cubic-bezier(0.23, 1, 0.32, 1)`.
* The verified badge settles with a short scale-in.
* `prefers-reduced-motion: reduce` removes every animation and transition and scrolls without smoothing.
* CSS uses the individual `translate`, `scale` and `rotate` properties only.

## 7. Accessibility contract

* axe WCAG 2.2 AA: zero violations at 1440x900, 390x844 and 360x800, light and dark, on all five panels.
* Zero horizontal overflow at every viewport; wide tables, diagrams and JSON scroll inside focusable regions.
* At 960px and below every visible button, input, select, textarea, link and tab is at least 44x44px.
* Focus ring: 2px focus color with 2px offset on every interactive element.
* Charts carry `role="img"` with a full text alternative or are `aria-hidden` next to the same numbers in text.
* The quarantine callout and every citation `<mark>` are programmatically focusable (`tabIndex={-1}`) for the golden path and quote jumps.

## 8. Stable hooks

The QA suite and parity checks depend on these; keep them when restyling.

`#tab-*`, `[role="tablist"]`, `[role="tab"]`, `.panel`, `data-testid="panel-*"`, `vendor-select`, `profile-select`, `golden-path`, `theme-toggle`, `risk-score`, `risk-band`, `false-met`, `verified-quotes`, `injections-blocked`, `quarantine-banner`, `injection-run-line`, `packet-editor`, `bucket-exact`, `bucket-review`, `bucket-missing`, `.row[data-qid]`, `.quote-jump`, `#mark-VA-XX`, `stamp-VA-XX`, `.stamp`, `.doc-btn`, `bulk-approve`, `payload-box`, `tester-result`, `tester-promoted`, `tester-rejected`, `download-oscal`, `download-tines`, `copy-json`, `utility-popover`, `.glass-popover`, `import-input`, `.serial`, `.rejections li`, `[data-testid^=ps-]`, and every `data-claim` attribute.
