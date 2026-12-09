// Renders docs/arch-light.png and docs/arch-dark.png (2x) from an inline SVG set in the app's three fonts.
// Usage: node render-arch.mjs [--out-copy DIR]
import { chromium } from '@playwright/test';
import { copyFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NM = resolve(ROOT, 'frontend/node_modules');
const font = (rel) => `data:font/woff2;base64,${readFileSync(resolve(NM, rel)).toString('base64')}`;
const claims = JSON.parse(readFileSync(resolve(ROOT, 'claims.json'), 'utf-8')).claims;

const THEMES = {
  light: { desk: '#ECECE4', sheet: '#F8F8F4', alt: '#F1F1E9', ink: '#102526', muted: '#4B5E5E', line: '#BAC0B7', accent: '#354C9C', mark: '#F6EB99', markInk: '#102526', stamp: '#C6F43D', stampInk: '#102526', danger: '#8E1F1A', dangerBg: '#FBE9E8', ok: '#175436', okBg: '#E4F2EA' },
  dark: { desk: '#111818', sheet: '#182222', alt: '#1D2929', ink: '#E6ECEB', muted: '#9BAEAD', line: '#2F3E3E', accent: '#94ADFF', mark: '#4A4315', markInk: '#F5F5DC', stamp: '#C6F43D', stampInk: '#102526', danger: '#F79A96', dangerBg: '#321A1A', ok: '#7EE2B8', okBg: '#132C24' },
};

function box(x, y, w, h, title, lines, t, opts = {}) {
  const fill = opts.fill ?? t.alt;
  const ink = opts.ink ?? t.ink;
  const sub = opts.sub ?? t.muted;
  let out = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${fill}" stroke="${opts.stroke ?? t.ink}" stroke-width="${opts.sw ?? 1.2}"/>`;
  if (opts.num) out += `<text x="${x + 18}" y="${y + 30}" class="mono" fill="${sub}" font-size="15">${opts.num}</text>`;
  out += `<text x="${x + 18}" y="${y + (opts.num ? 58 : 38)}" class="head" fill="${ink}">${title}</text>`;
  let ly = y + (opts.num ? 88 : 68);
  for (const l of lines) {
    const cls = l.mono ? 'mono' : 'body';
    out += `<text x="${x + 18}" y="${ly}" class="${cls}" fill="${l.color ?? (l.mono ? ink : sub)}" font-size="${l.size ?? (l.mono ? 15 : 16)}">${l.text}</text>`;
    ly += l.gap ?? 26;
  }
  return out;
}

const arrow = (x1, y1, x2, y2, t, label, lx, ly) =>
  `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${t.ink}" stroke-width="1.6" fill="none" marker-end="url(#ah)"/>` +
  (label ? `<text x="${lx}" y="${ly}" class="mono" fill="${t.muted}" font-size="14">${label}</text>` : '');

function svg(t) {
  const W = 1640;
  const H = 780;
  const gateChecks = ['01 status in enum', '02 quote at least 18 chars', '03 no reviewer directive', '04 cited document exists', '05 verbatim substring', '06 outside quarantined lines', '07 cited page matches', '08 control evidence anchor', '09 wording fits the status'];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="${t.ink}"/></marker></defs>
  <rect width="${W}" height="${H}" fill="${t.desk}"/>
  <rect x="24" y="24" width="${W - 54}" height="${H - 54}" rx="2" fill="${t.sheet}" stroke="${t.line}"/>
  <rect x="30" y="30" width="${W - 54}" height="${H - 54}" rx="2" fill="none" stroke="${t.line}" opacity="0.6"/>
  <text x="64" y="86" class="title" fill="${t.ink}">VendorAuditAI data flow</text>
  <text x="64" y="118" class="body" fill="${t.muted}" font-size="17">Every status must survive the verbatim quote gate before the deterministic scorer ever sees it.</text>
  <line x1="24" x2="${W - 30}" y1="142" y2="142" stroke="${t.line}" stroke-dasharray="5 5"/>

  ${box(64, 172, 280, 196, 'Vendor packet', [{ text: 'SOC 2 Type II excerpt' }, { text: 'Security policy' }, { text: 'Pen-test summary' }, { text: 'meridian-ledger.invalid', mono: true }], t, { num: 'in · untrusted text' })}
  ${box(64, 400, 280, 168, 'Candidate claims', [{ text: 'extractor output, untrusted' }, { text: '{status, evidence_quote,', mono: true }, { text: ' doc, page, control_ids}', mono: true }], t, { num: 'in · untrusted claims' })}

  ${box(392, 172, 270, 196, 'Injection detector', [{ text: 'zero-width chars stripped' }, { text: 'lookalike letters mapped' }, { text: 'lines joined across wraps' }, { text: 'quarantine per line', mono: true, color: t.danger }], t, { num: 'detector view only', fill: t.dangerBg, stroke: t.danger, ink: t.danger, sub: t.danger })}

  ${box(712, 172, 330, 396, 'Verbatim Quote Gate', [...gateChecks.map((c) => ({ text: c, mono: true, color: t.markInk, gap: 27 })), { text: 'any failure: insufficient_evidence', mono: true, color: t.markInk, size: 14 }], t, { num: 'gate_rules.json · Python = TypeScript', fill: t.mark, sw: 2.2, ink: t.markInk, sub: t.markInk })}

  ${box(1090, 172, 250, 196, 'Risk scorer', [{ text: 'met 1 · partial 0.5 · else 0' }, { text: 'data-class thresholds' }, { text: 'critical-control floor' }, { text: '54.3/100 Critical Risk', mono: true }], t, { num: 'pure code, no model' })}
  ${box(1090, 400, 250, 168, '3-bucket triage', [{ text: 'Exact Match: stamp' }, { text: 'Cited: human review' }, { text: 'Insufficient: route to SME' }], t, { num: 'reviewer queue' })}

  ${box(1388, 172, 210, 118, 'OSCAL 1.2.1', [{ text: 'assessment-results', mono: true }], t, { num: 'export', fill: t.okBg, stroke: t.ok, ink: t.ok, sub: t.ok })}
  ${box(1388, 312, 210, 118, 'Tines story', [{ text: '6 stages · 0 substories', mono: true }], t, { num: 'export', fill: t.okBg, stroke: t.ok, ink: t.ok, sub: t.ok })}
  ${box(1388, 452, 210, 116, 'Local ledger', [{ text: 'localStorage + idb', mono: true }], t, { num: 'browser state', fill: t.okBg, stroke: t.ok, ink: t.ok, sub: t.ok })}

  ${arrow(344, 270, 388, 270, t)}
  ${arrow(662, 270, 708, 270, t)}
  <text x="666" y="258" class="mono" fill="${t.muted}" font-size="14">lines</text>
  ${arrow(344, 484, 708, 484, t, 'one claim per question', 420, 472)}
  ${arrow(1042, 270, 1086, 270, t)}
  <text x="1046" y="258" class="mono" fill="${t.muted}" font-size="14">pass</text>
  ${arrow(1042, 484, 1086, 484, t)}
  <text x="1046" y="472" class="mono" fill="${t.muted}" font-size="14">rows</text>
  ${arrow(1340, 231, 1384, 231, t)}
  ${arrow(1340, 371, 1384, 371, t)}
  ${arrow(1340, 510, 1384, 510, t)}
  ${arrow(1215, 368, 1215, 396, t)}

  <line x1="24" x2="${W - 30}" y1="608" y2="608" stroke="${t.line}" stroke-dasharray="5 5"/>
  <rect x="64" y="632" width="${W - 128}" height="84" rx="2" fill="${t.alt}" stroke="${t.line}"/>
  <text x="88" y="666" class="mono" fill="${t.ink}" font-size="17">${claims.packets_passed} packets passed · ${claims.false_met_rate} false met · ${claims.injection_resistance} injection resistance · ${claims.spoofs_rejected} spoofed quotes rejected</text>
  <text x="88" y="698" class="body" fill="${t.muted}" font-size="16">Trusting the same extractor output would mark ${claims.baseline_false_met_rate} of its met answers falsely. Synthetic seed 20261207, RFC 2606 .invalid vendors.</text>
</svg>`;
}

function html(theme) {
  const t = THEMES[theme];
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  @font-face { font-family: 'Libre Caslon Text'; font-weight: 700; src: url(${font('@fontsource/libre-caslon-text/files/libre-caslon-text-latin-700-normal.woff2')}) format('woff2'); }
  @font-face { font-family: 'Work Sans Variable'; font-weight: 100 900; src: url(${font('@fontsource-variable/work-sans/files/work-sans-latin-wght-normal.woff2')}) format('woff2-variations'); }
  @font-face { font-family: 'Inconsolata Variable'; font-weight: 200 900; src: url(${font('@fontsource-variable/inconsolata/files/inconsolata-latin-wght-normal.woff2')}) format('woff2-variations'); }
  html, body { margin: 0; background: ${t.desk}; }
  .title { font-family: 'Libre Caslon Text'; font-weight: 700; font-size: 34px; }
  .head { font-family: 'Libre Caslon Text'; font-weight: 700; font-size: 22px; }
  .body { font-family: 'Work Sans Variable'; font-weight: 450; }
  .mono { font-family: 'Inconsolata Variable'; font-weight: 500; font-variant-numeric: tabular-nums; }
  </style></head><body>${svg(t)}</body></html>`;
}

const copyDir = process.argv.includes('--out-copy') ? process.argv[process.argv.indexOf('--out-copy') + 1] : null;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
for (const theme of ['light', 'dark']) {
  const page = await browser.newPage({ viewport: { width: 1640, height: 780 }, deviceScaleFactor: 2 });
  await page.setContent(html(theme), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const ok = await page.evaluate(() => ['700 34px "Libre Caslon Text"', '16px "Work Sans Variable"', '15px "Inconsolata Variable"'].every((f) => document.fonts.check(f)));
  if (!ok) throw new Error('fonts failed to load for architecture diagram');
  const out = resolve(ROOT, `docs/arch-${theme}.png`);
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1640, height: 780 } });
  const size = statSync(out).size;
  if (size >= 1_000_000) throw new Error(`${out} is ${size} bytes (limit 1 MB)`);
  console.log(`wrote docs/arch-${theme}.png (${size} bytes)`);
  if (copyDir) {
    mkdirSync(copyDir, { recursive: true });
    copyFileSync(out, resolve(copyDir, `arch-${theme}.png`));
  }
  await page.close();
}
await browser.close();
