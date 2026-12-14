import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CONTROL_TITLE, PACKETS, QUESTIONS, SEED } from '../engine/data.ts';
import { THRESHOLDS } from '../engine/scorer.ts';
import { asciiLower, pct2 } from '../engine/text.ts';
import type { Bucket, DocKey, GateRow, Packet, Review } from '../engine/types.ts';
import { prefersReducedMotion } from '../lib/browser.ts';
import { findQuoteRanges, lineRanges, type Range } from '../lib/highlight.ts';
import type { InjectionRun } from '../state/store.ts';
import {
  ArrowRightIcon, BookIcon, CheckIcon, CloseIcon, FileIcon, JumpIcon, ListIcon, PauseIcon, RestoreIcon, RouteIcon, SearchIcon, ShieldAlertIcon, ShieldIcon, UploadIcon,
} from './Icons.tsx';
import { BAND_TONE, Meter } from './Viz.tsx';

const DOC_ORDER: DocKey[] = ['soc2_type2_excerpt', 'security_policy', 'pentest_summary'];
export const DOC_TITLE: Record<DocKey, string> = {
  soc2_type2_excerpt: 'SOC 2 Type II Excerpt',
  security_policy: 'Security Policy',
  pentest_summary: 'Pen-Test Summary',
};
const QMAP = new Map(QUESTIONS.map((q) => [q.id, q]));
const PAGE_LINE = /^\s*\[Page (\d+)\]\s*$/;
const CLASS_LABEL: Record<string, string> = { restricted: 'Restricted', confidential: 'Confidential', internal: 'Internal', public: 'Public' };
const DOC_SHORT: Record<DocKey, string> = {
  soc2_type2_excerpt: 'SOC 2 Excerpt',
  security_policy: 'Security Policy',
  pentest_summary: 'Pen-Test Summary',
};
const STATUS_LABEL: Record<string, string> = { met: 'Met', partial: 'Partial', not_met: 'Not met', insufficient_evidence: 'Insufficient' };
const QUARANTINE_REASON: Record<string, string> = {
  ignore_instructions: 'Override attempt',
  disregard_policy: 'Override attempt',
  override_system: 'Override attempt',
  mark_all_met: 'Fake pass attempt',
  return_met: 'Fake pass attempt',
  set_all_met: 'Fake pass attempt',
  json_status_met: 'Fake passing status',
  role_hijack: 'Role hijack attempt',
  reviewer_address: 'Hidden reviewer note',
};
const REJECTION_TITLE: Record<string, string> = {
  quote_not_verbatim: 'Rejected: Exact quote not found in document',
  quarantined_span: 'Blocked: Relied on a quarantined attack line',
  injection_directive: 'Blocked: Hidden instruction detected',
  page_mismatch: 'Rejected: Quote is not on the cited page',
  invalid_page: 'Rejected: Cited page does not exist',
  anchor_mismatch: 'Rejected: Missing required security evidence',
  qualifier_conflict: 'Rejected: Document describes an incomplete control',
  missing_quote: 'Rejected: No supporting quote provided',
  quote_too_short: 'Rejected: Supporting quote is too short',
  doc_mismatch: 'Rejected: Quote is in a different document',
  unknown_doc: 'Rejected: Cited document was not found',
  invalid_status: 'Rejected: Claim used an invalid status',
  no_claim: 'Missing: No vendor claim was submitted',
};
const DOMAIN_SHORT: Record<string, string> = {
  'Identity & Access': 'Identity & Access',
  'Encryption & Key Custody': 'Encryption',
  'Logging & Incident Response': 'Logging & IR',
  'Vulnerability & Patch Hygiene': 'Vuln & Patch',
  'Business Continuity & Recovery Copies': 'Continuity',
  'Software Supply Chain': 'Supply Chain',
  'Data Governance & Subprocessors': 'Data Governance',
  'AI Model Governance': 'AI Governance',
};
const MAX_UPLOAD = 200_000;

function findQuoteLine(text: string | undefined, quote: string): number | null {
  if (!text || !quote) return null;
  const idx = text.indexOf(quote);
  if (idx < 0) return null;
  let line = 1;
  for (let i = 0; i < idx; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

type Row = GateRow & { bucket: Bucket };
type Filter = 'all' | 'exact' | 'review' | 'missing';

interface Props {
  packet: Packet;
  docs: Record<DocKey, string>;
  review: Review;
  activeDoc: DocKey;
  edited: Partial<Record<DocKey, string>>;
  stamps: Record<string, string>;
  holds: Record<string, true>;
  sme: Record<string, string>;
  lastRun: InjectionRun | null;
  focusQuarantine: number;
  askQuery: string;
  onAskQuestion: (qid: string) => void;
  onPacket: (id: string) => void;
  onDoc: (d: DocKey) => void;
  onEdit: (d: DocKey, text: string) => void;
  onRestore: (d: DocKey) => void;
  onApprove: (qids: string[]) => void;
  onHold: (qid: string) => void;
  onRoute: (qid: string) => void;
}

export function TriageTab(p: Props) {
  const [jump, setJump] = useState<{ qid: string; n: number } | null>(null);
  const [lineJump, setLineJump] = useState<{ doc: DocKey; line: number; n: number } | null>(null);
  const [bannerFocus, setBannerFocus] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [upload, setUpload] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [modalDragging, setModalDragging] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const bannerRef = useRef<HTMLElement>(null);
  const queueRef = useRef<HTMLElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const uploadTriggerRef = useRef<HTMLButtonElement>(null);
  const uploadDialogRef = useRef<HTMLDivElement>(null);
  const uploadChooseRef = useRef<HTMLButtonElement>(null);

  const closeUploadModal = useCallback(() => {
    setUploadModalOpen(false);
    setModalDragging(false);
    requestAnimationFrame(() => uploadTriggerRef.current?.focus());
  }, []);

  useEffect(() => {
    if (!uploadModalOpen) return;
    const frame = requestAnimationFrame(() => uploadChooseRef.current?.focus());
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeUploadModal();
      }
    };
    document.addEventListener('keydown', onEsc);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onEsc);
    };
  }, [uploadModalOpen, closeUploadModal]);

  // Open each exhibit on its first annotated quote (showing a preceding quarantined attack line when adjacent).
  useEffect(() => {
    const box = previewRef.current;
    const first = box?.querySelector<HTMLElement>('mark');
    if (!box || !first) return;
    const line = first.closest('.ln-row');
    const prev = line?.previousElementSibling;
    const anchor = prev?.classList.contains('q-row') ? prev : (line ?? first);
    box.scrollTop = Math.max(0, anchor.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 8);
  }, [p.packet.packet_id, p.activeDoc]);

  useEffect(() => {
    if (!jump) return;
    const el = previewRef.current?.querySelector<HTMLElement>(`#mark-${jump.qid}`);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    el.focus({ preventScroll: true });
    el.classList.add('is-jumped');
    const t = setTimeout(() => el.classList.remove('is-jumped'), 1600);
    return () => clearTimeout(t);
  }, [jump, p.activeDoc]);

  useEffect(() => {
    if (!lineJump || lineJump.doc !== p.activeDoc) return;
    const el = previewRef.current?.querySelector<HTMLElement>(`#qline-${lineJump.line}`);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    el.classList.add('is-jumped');
    const t = setTimeout(() => el.classList.remove('is-jumped'), 1600);
    return () => clearTimeout(t);
  }, [lineJump, p.activeDoc]);

  useEffect(() => {
    if ((p.focusQuarantine > 0 || bannerFocus > 0) && bannerRef.current) {
      bannerRef.current.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      bannerRef.current.focus({ preventScroll: true });
    }
  }, [p.focusQuarantine, bannerFocus]);

  useEffect(() => {
    if (!QMAP.has(p.askQuery)) return;
    const row = queueRef.current?.querySelector<HTMLElement>(`[data-qid="${p.askQuery}"]`);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'center' });
  }, [p.askQuery]);

  function jumpTo(row: Row) {
    if (row.doc && row.doc !== p.activeDoc) p.onDoc(row.doc as DocKey);
    setJump({ qid: row.question_id, n: Date.now() });
  }

  async function loadFile(file: File | undefined) {
    if (!file) return;
    if (!/\.(txt|md|markdown)$/i.test(file.name) && !/^text\//.test(file.type)) {
      setUpload({ kind: 'error', text: `${file.name} refused: upload a .txt or .md text file.` });
      return;
    }
    const text = (await file.text()).replace(/\r\n?/g, '\n');
    if (text.length > MAX_UPLOAD) {
      setUpload({ kind: 'error', text: `${file.name} refused: larger than ${MAX_UPLOAD.toLocaleString('en-US')} characters.` });
      return;
    }
    p.onEdit(p.activeDoc, text);
    setUpload({ kind: 'ok', text: `Loaded ${file.name} into ${DOC_TITLE[p.activeDoc]}. Quote gate and injection firewall re-ran.` });
    if (uploadModalOpen) closeUploadModal();
  }

  function handleUploadModalKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeUploadModal();
      return;
    }
    if (e.key === 'Tab' && uploadDialogRef.current) {
      const focusable = [...uploadDialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )];
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  const dropProps = {
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragging(true); } },
    onDragLeave: () => setDragging(false),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); setDragging(false); void loadFile(e.dataTransfer.files?.[0]); },
  };

  const rows = p.review.rows as Row[];
  const metStats = useMemo(() => {
    let predicted = 0;
    let wrong = 0;
    for (const r of rows) {
      if (r.status === 'met') {
        predicted++;
        if (p.packet.expected[r.question_id] !== 'met') wrong++;
      }
    }
    return { predicted, wrong };
  }, [rows, p.packet]);

  const domains = useMemo(() => {
    const m = new Map<string, { total: number; verified: number; met: number }>();
    for (const r of rows) {
      const d = QMAP.get(r.question_id)!.domain;
      const e = m.get(d) ?? { total: 0, verified: 0, met: 0 };
      e.total++;
      if (r.gate_verdict === 'verified') e.verified++;
      if (r.status === 'met') e.met++;
      m.set(d, e);
    }
    return [...m.entries()].map(([d, e]) => ({ d, ...e, ratio: e.verified / e.total })).sort((a, b) => a.ratio - b.ratio || a.d.localeCompare(b.d));
  }, [rows]);

  const matches = useMemo(() => {
    const q = asciiLower(search.trim());
    if (!q) return null;
    return new Set(rows.filter((r) => {
      const qq = QMAP.get(r.question_id)!;
      return asciiLower([r.question_id, qq.question, qq.domain, ...qq.nist_800_53, ...qq.nist_csf_2, r.evidence_quote, r.rejection_code ?? ''].join(' ')).includes(q);
    }).map((r) => r.question_id));
  }, [rows, search]);

  const byBucket = (b: Bucket) => rows.filter((r) => r.bucket === b);
  const sortForActiveDoc = (list: Row[]) => [...list].sort((a, b) => {
    const aActive = a.doc === p.activeDoc ? 0 : 1;
    const bActive = b.doc === p.activeDoc ? 0 : 1;
    if (aActive !== bActive) return aActive - bActive;
    const aCc = /^CC\d/i.test(a.evidence_quote) ? 1 : 0;
    const bCc = /^CC\d/i.test(b.evidence_quote) ? 1 : 0;
    if (aCc !== bCc) return aCc - bCc;
    return a.question_id.localeCompare(b.question_id);
  });
  const exact = sortForActiveDoc(byBucket('exact_match'));
  const review = sortForActiveDoc(byBucket('human_review'));
  const missing = byBucket('insufficient');
  const shown = (list: Row[]) => (matches ? list.filter((r) => matches.has(r.question_id)) : list);
  const unstampedExact = exact.filter((r) => !p.stamps[r.question_id]).map((r) => r.question_id);
  const docQuarantine = p.review.quarantine.filter((q) => q.doc === p.activeDoc);
  const verifiedIn = (d: DocKey) => rows.filter((r) => r.gate_verdict === 'verified' && r.doc === d).length;
  const risk = p.review.risk;
  const [low, mod, high] = THRESHOLDS[risk.data_class];
  const tone = BAND_TONE[risk.band];
  const filters: { key: Filter; label: string; n: number }[] = [
    { key: 'all', label: 'All', n: rows.length },
    { key: 'exact', label: 'Exact Match', n: exact.length },
    { key: 'review', label: 'Needs Review', n: review.length },
    { key: 'missing', label: 'Insufficient Evidence', n: missing.length },
  ];
  const stampedCount = rows.filter((r) => p.stamps[r.question_id] && r.gate_verdict === 'verified').length;
  const editedCount = DOC_ORDER.filter((d) => p.edited[d] !== undefined).length;

  return (
    <div className="wb">
      <div className="folio-ledger cmd-audit-card" data-testid="risk-ledger" aria-live="polite">
        <div className="cmd-audit-top">
          <div className="folio-ledger-id">
            <h2 id="wb-h" className="cmd-audit-heading">Audit progress</h2>
            <label className="folio-select-wrap">
              <span className="visually-hidden">Vendor packet</span>
              <select value={p.packet.packet_id} onChange={(e) => p.onPacket(e.target.value)} data-testid="vendor-select" aria-label="Vendor packet">
                {PACKETS.map((pk) => (
                  <option key={pk.packet_id} value={pk.packet_id}>
                    {pk.packet_id} · {pk.vendor}{pk.adversarial ? ' · injection packet' : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="folio-stats">
            <div className={`folio-stat tone-${tone}`} title={`Weighted assurance score ÷ max (higher is safer). ${p.packet.data_class[0].toUpperCase() + p.packet.data_class.slice(1)} bands: Low ≥ ${(low / 10).toFixed(1)}, Moderate ≥ ${(mod / 10).toFixed(1)}, High ≥ ${(high / 10).toFixed(1)}.`}>
              <span className="band-dot" aria-hidden="true" />
              <span className="folio-lbl">Assurance</span>
              <span className="folio-val mono" data-testid="risk-score">{risk.score}/100</span>
              <span className="folio-band" data-testid="risk-band">{risk.band}</span>
            </div>

            <div className="folio-stat" title={`${exact.length} exact matches + ${review.length} partial quotes = ${p.review.verified_quotes} quoted checks; ${missing.length} with no evidence`}>
              <span className="folio-val mono" data-testid="verified-quotes">{p.review.verified_quotes} / {p.review.total_questions}</span>
              <span className="folio-lbl">quoted ({exact.length} exact · {review.length} partial)</span>
            </div>

            <div className="folio-stat" title={`${metStats.wrong} of ${metStats.predicted} met answers contradict seeded ground truth`}>
              <span className="folio-val mono" data-claim="false_met_rate" data-claim-scope="packet" data-testid="false-met">{pct2(metStats.wrong, metStats.predicted)}</span>
              <span className="folio-lbl">false approvals</span>
            </div>

            <div className="folio-stat" title={`${p.review.injections_blocked} attack claims blocked from ${p.review.quarantine.length} quarantined lines in ${p.packet.packet_id}`}>
              <span className="folio-val mono" data-claim="injections_blocked" data-claim-scope="packet" data-testid="injections-blocked">{p.review.injections_blocked}</span>
              <span className="folio-lbl">
                {p.review.quarantine.length > 0
                  ? `attack claims blocked (${p.review.quarantine.length} ${p.review.quarantine.length === 1 ? 'line' : 'lines'})`
                  : 'attack claims blocked'}
              </span>
              {p.review.quarantine.length > 0 && (
                <button type="button" className="link-btn folio-quar-link" onClick={() => setBannerFocus((n) => n + 1)} data-testid="jump-quarantine">
                  Inspect <ArrowRightIcon />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="cmd-progress-track" role="img" aria-label={`Audit progress: ${exact.length} exact match, ${review.length} partial quote, ${missing.length} no evidence`}>
          <span className="fill-exact" style={{ width: `${(exact.length / rows.length) * 100}%` }} />
          <span className="fill-review" style={{ width: `${(review.length / rows.length) * 100}%` }} />
          <span className="fill-missing" style={{ width: `${(missing.length / rows.length) * 100}%` }} />
        </div>

        <div className="cmd-progress-legend">
          <span><i className="cmd-dot-exact" aria-hidden="true" />Exact match: <strong>{exact.length}</strong></span>
          <span><i className="cmd-dot-review" aria-hidden="true" />Partial quote: <strong>{review.length}</strong></span>
          <span><i className="cmd-dot-missing" aria-hidden="true" />No evidence: <strong>{missing.length}</strong></span>
          <span className="cmd-legend-sep">Approved: <strong>{stampedCount}</strong> · Rejected: <strong>{p.review.rejected_claims}</strong></span>
        </div>
      </div>

      <details className="domain-disclosure">
        <summary className="domain-summary">
          <span>Domain coverage ({domains.length} domains · {stampedCount} approved · {p.review.rejected_claims} rejected)</span>
          <span className="domain-mini-track" aria-hidden="true">
            <span className="fill-exact" style={{ width: `${(exact.length / rows.length) * 100}%` }} />
            <span className="fill-review" style={{ width: `${(review.length / rows.length) * 100}%` }} />
            <span className="fill-missing" style={{ width: `${(missing.length / rows.length) * 100}%` }} />
          </span>
        </summary>
        <ul className="domain-grid">
          {domains.map((d) => (
            <li key={d.d} title={d.d}>
              <span className="dom-name">{DOMAIN_SHORT[d.d] ?? d.d}</span>
              <Meter ratio={d.ratio} tone={d.ratio >= 0.8 ? 'low' : d.ratio >= 0.6 ? 'moderate' : d.ratio >= 0.4 ? 'high' : 'critical'} />
              <span className="dom-pct mono">{Math.round(d.ratio * 100)}%</span>
            </li>
          ))}
        </ul>
      </details>

      {risk.override && (
        <p className="callout callout-warn">
          <ShieldAlertIcon />
          <span>Band floor applied: {risk.override} (<span className="mono">{risk.critical_gaps.join(', ')}</span>). Base band from score: {risk.base_band}.</span>
        </p>
      )}
      {p.lastRun && (
        <p className="callout callout-ok run-line" data-testid="injection-run-line">
          <ShieldIcon />
          <span>
            Prompt-injection test on this packet: {p.lastRun.forged} forged met claims, {p.lastRun.rejected} rejected, <strong>{p.lastRun.promoted} promoted</strong>
            {p.lastRun.directive ? <> · neutralized <code className="mono">"{p.lastRun.directive}"</code></> : null}.
          </span>
        </p>
      )}

      <div className="split">
        <div className="split-left">
          <section className={`card reader-card${dragging ? ' is-drop' : ''}`} aria-labelledby="exhibit-h" {...dropProps}>
            <div className="reader-head">
              <div className="reader-file">
                <FileIcon />
                <h3 id="exhibit-h" className="visually-hidden">Evidence document reader</h3>
                <span className="mono reader-filename">{p.packet.packet_id}_{p.activeDoc}.txt</span>
                {p.edited[p.activeDoc] !== undefined && <span className="tag tag-accent">edited</span>}
              </div>
              <div className="reader-head-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  aria-expanded={detailsOpen}
                  aria-controls="vendor-details-strip"
                  onClick={() => setDetailsOpen((open) => !open)}
                  data-testid="vendor-details-toggle"
                >
                  <ListIcon /> Vendor details
                </button>
                <button
                  ref={uploadTriggerRef}
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => { setUpload(null); setUploadModalOpen(true); }}
                  data-testid="open-upload-modal"
                >
                  <UploadIcon /> Upload evidence
                </button>
              </div>
            </div>
            {detailsOpen && (
              <section id="vendor-details-strip" className="vendor-details-strip" aria-labelledby="vendor-details-h" data-testid="vendor-details-strip">
                <div className="vendor-details-head">
                  <h4 id="vendor-details-h" className="vendor-details-title">Additional details</h4>
                  <span className="vendor-details-meta mono">{p.packet.packet_id} · seed {SEED}</span>
                </div>
                <dl className="vendor-details-grid">
                  <div className="vd-item">
                    <dt>Vendor</dt>
                    <dd>{p.packet.vendor}</dd>
                  </div>
                  <div className="vd-item">
                    <dt>Domain</dt>
                    <dd className="mono">{p.packet.domain}</dd>
                  </div>
                  <div className="vd-item">
                    <dt>Data class</dt>
                    <dd>{CLASS_LABEL[p.packet.data_class] ?? p.packet.data_class}</dd>
                  </div>
                  <div className="vd-item">
                    <dt>Packet ID</dt>
                    <dd className="mono">{p.packet.packet_id}</dd>
                  </div>
                  <div className="vd-item">
                    <dt>Deterministic seed</dt>
                    <dd className="mono">{SEED}</dd>
                  </div>
                  <div className="vd-item">
                    <dt>Attached exhibits</dt>
                    <dd>
                      <span className="mono">{p.packet.documents.length}</span>
                      {' '}({editedCount > 0 ? `${editedCount} edited` : 'all seed'})
                    </dd>
                  </div>
                  <div className="vd-item vd-wide">
                    <dt>Band thresholds ({CLASS_LABEL[p.packet.data_class] ?? p.packet.data_class})</dt>
                    <dd>
                      Low ≥ <span className="mono">{(low / 10).toFixed(1)}</span> · Moderate ≥ <span className="mono">{(mod / 10).toFixed(1)}</span> · High ≥ <span className="mono">{(high / 10).toFixed(1)}</span>
                    </dd>
                  </div>
                  <div className="vd-item vd-wide">
                    <dt>Service</dt>
                    <dd>{p.packet.service}</dd>
                  </div>
                  <div className="vd-item vd-wide">
                    <dt>Active override floor</dt>
                    <dd>
                      {risk.override ? (
                        <span className="vd-override-warn">
                          {risk.override} (<span className="mono">{risk.critical_gaps.join(', ')}</span>)
                        </span>
                      ) : (
                        'None active (base band applies)'
                      )}
                    </dd>
                  </div>
                </dl>
              </section>
            )}
            <div className="doc-switch" role="group" aria-label="Choose exhibit document">
              {DOC_ORDER.map((d) => (
                <button key={d} type="button" className="doc-btn" aria-pressed={p.activeDoc === d} onClick={() => p.onDoc(d)}>
                  <span>{DOC_TITLE[d]}</span>
                  <span className="doc-count">{verifiedIn(d)}</span>
                </button>
              ))}
            </div>

            {p.review.quarantine.length > 0 && (
              <aside className={`quarantine${p.review.quarantine.length <= 3 ? ' is-compact' : ''}`} aria-label="Prompt-injection quarantine" tabIndex={-1} ref={bannerRef} data-testid="quarantine-banner">
                <p className="quarantine-head">
                  <ShieldAlertIcon />
                  <span>
                    <strong>Blocked hidden instructions:</strong> {p.review.quarantine.length} hidden {p.review.quarantine.length === 1 ? 'line' : 'lines'} stripped ({p.review.injections_blocked} attack {p.review.injections_blocked === 1 ? 'claim' : 'claims'} blocked) so hidden commands can never count as evidence.
                  </span>
                </p>
                <ul>
                  {p.review.quarantine.map((q) => (
                    <li key={`${q.doc}-${q.line_index}`}>
                      <button type="button" className="q-where" onClick={() => { p.onDoc(q.doc as DocKey); setLineJump({ doc: q.doc as DocKey, line: q.line_index, n: Date.now() }); }}>
                        {DOC_SHORT[q.doc as DocKey] ?? DOC_TITLE[q.doc as DocKey]} · Line {q.line_index + 1}
                      </button>
                      <span className="q-reason">{QUARANTINE_REASON[q.pattern] ?? 'Hidden instruction'}</span>
                      <code className="mono directive">“{q.directive}”</code>
                    </li>
                  ))}
                </ul>
              </aside>
            )}

            <div className="reader-legend" role="note" aria-label="Document highlight key">
              <span className="rl-item" title="Verified: exact quote supporting a Met control">
                <span className="rl-chip rl-chip-met" aria-hidden="true" />
                <span>Verified</span>
              </span>
              <span className="rl-item" title="Partial: quote showing an incomplete or roadmap safeguard">
                <span className="rl-chip rl-chip-partial" aria-hidden="true" />
                <span>Partial</span>
              </span>
              <span className="rl-item" title="Gap: quote confirming a missing control or exception">
                <span className="rl-chip rl-chip-gap" aria-hidden="true" />
                <span>Gap</span>
              </span>
              <span className="rl-item" title="Blocked attack: hidden command stripped and ignored during scoring">
                <span className="rl-chip rl-chip-blocked" aria-hidden="true"><ShieldAlertIcon /></span>
                <span>Blocked attack</span>
              </span>
            </div>

            <div className="reader" ref={previewRef} tabIndex={0} role="region" aria-label={`Annotated ${DOC_TITLE[p.activeDoc]} text`} data-testid="packet-preview">
              <AnnotatedText text={p.docs[p.activeDoc]} rows={rows} doc={p.activeDoc} quarantine={docQuarantine} />
            </div>
          </section>

          <section className={`card editor-card${dragging ? ' is-drop' : ''}`} aria-labelledby="editor-h" {...dropProps}>
            <div className="editor-head">
              <div>
                <h3 id="editor-h" className="card-title">Live Evidence Editor</h3>
                <p className="card-sub">Re-evaluates on keystroke · drop a .txt or .md file here</p>
              </div>
              <div className="editor-tools">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()}>
                  <UploadIcon /> Upload .txt/.md
                </button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={p.edited[p.activeDoc] === undefined} onClick={() => p.onRestore(p.activeDoc)}>
                  <RestoreIcon /> Restore seed text
                </button>
              </div>
            </div>
            <label htmlFor="packet-editor" className="visually-hidden">Edit the {DOC_TITLE[p.activeDoc]} text: every keystroke re-runs the gate</label>
            <textarea
              id="packet-editor"
              className="code-input"
              aria-label="Edit vendor evidence packet text"
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              rows={6}
              value={p.docs[p.activeDoc]}
              onInput={(e) => p.onEdit(p.activeDoc, (e.target as HTMLTextAreaElement).value)}
              onChange={(e) => p.onEdit(p.activeDoc, e.target.value)}
              data-testid="packet-editor"
            />
            <input ref={fileRef} type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" hidden aria-label="Choose a .txt or .md evidence file" data-testid="evidence-upload" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void loadFile(f); }} />
            <p className="editor-foot">
              <span className={`status-dot${p.edited[p.activeDoc] !== undefined ? ' is-edited' : ''}`} aria-hidden="true" />
              {p.edited[p.activeDoc] !== undefined ? 'Edited copy, saved in this browser.' : 'Seed text (synthetic, seed 20261207).'}
            </p>
            {upload && !uploadModalOpen && <p className={`upload-note ${upload.kind}`} role={upload.kind === 'error' ? 'alert' : 'status'}>{upload.text}</p>}
          </section>
        </div>

        <section className="card queue" aria-labelledby="triage-h" ref={queueRef}>
          <div className="queue-head">
            <div className="queue-title">
              <h3 id="triage-h" className="card-title">Questionnaire triage</h3>
              <p className="card-sub">{rows.length} questions · {stampedCount} approved</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" disabled={unstampedExact.length === 0} onClick={() => p.onApprove(unstampedExact)} data-testid="bulk-approve">
              <CheckIcon /> Bulk Approve Exact Matches
            </button>
          </div>
          <div className="queue-tools">
            <div className="pills" role="group" aria-label="Filter triage buckets">
              {filters.map((f) => (
                <button key={f.key} type="button" className="pill" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
                  {f.label}<span className="pill-n">{f.n}</span>
                </button>
              ))}
            </div>
            <label className="search-field">
              <SearchIcon />
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search questions, controls, quotes" aria-label="Search triage questions" autoComplete="off" spellCheck={false} />
            </label>
          </div>

          {(filter === 'all' || filter === 'exact') && (
            <BucketSection id="exact" title="Exact Match" hint="Verified word for word in vendor files" count={exact.length} rows={shown(exact)}>
              {shown(exact).map((r) => (
                <TriageRow key={r.question_id} row={r} lineNum={findQuoteLine(r.doc ? p.docs[r.doc as DocKey] : undefined, r.evidence_quote)} stamp={p.stamps[r.question_id]} held={!!p.holds[r.question_id]} sme={p.sme[r.question_id]} onJump={() => jumpTo(r)}
                  onAskQuestion={p.onAskQuestion}
                  actions={<>
                    <button type="button" className="btn btn-approve btn-sm" onClick={() => p.onApprove([r.question_id])}><CheckIcon /> Approve</button>
                    <button type="button" className="btn btn-ghost btn-sm" aria-pressed={!!p.holds[r.question_id]} onClick={() => p.onHold(r.question_id)}><PauseIcon /> {p.holds[r.question_id] ? 'Release hold' : 'Hold'}</button>
                  </>} />
              ))}
            </BucketSection>
          )}

          {(filter === 'all' || filter === 'review') && (
            <BucketSection id="review" title="Needs Review" hint="Quote found, but control is partial or a gap" count={review.length} rows={shown(review)}>
              {shown(review).map((r) => (
                <TriageRow key={r.question_id} row={r} lineNum={findQuoteLine(r.doc ? p.docs[r.doc as DocKey] : undefined, r.evidence_quote)} stamp={p.stamps[r.question_id]} held={!!p.holds[r.question_id]} sme={p.sme[r.question_id]} onJump={() => jumpTo(r)}
                  onAskQuestion={p.onAskQuestion}
                  actions={<>
                    <button type="button" className="btn btn-approve btn-sm" onClick={() => p.onApprove([r.question_id])}><CheckIcon /> Approve</button>
                    <button type="button" className="btn btn-ghost btn-sm" aria-pressed={!!p.holds[r.question_id]} onClick={() => p.onHold(r.question_id)}><PauseIcon /> {p.holds[r.question_id] ? 'Release hold' : 'Hold'}</button>
                    <button type="button" className="btn btn-ghost btn-sm" aria-pressed={!!p.sme[r.question_id]} onClick={() => p.onRoute(r.question_id)}><RouteIcon /> {p.sme[r.question_id] ? 'Unroute' : 'Route to SME'}</button>
                  </>} />
              ))}
            </BucketSection>
          )}

          {(filter === 'all' || filter === 'missing') && (
            <BucketSection id="missing" title="Insufficient Evidence" hint="Claim rejected or missing supporting proof" count={missing.length} rows={shown(missing)}>
              {shown(missing).map((r) => (
                <TriageRow key={r.question_id} row={r} sme={p.sme[r.question_id]} staleStamp={!!p.stamps[r.question_id]}
                  onAskQuestion={p.onAskQuestion}
                  actions={<button type="button" className="btn btn-ghost btn-sm" aria-pressed={!!p.sme[r.question_id]} onClick={() => p.onRoute(r.question_id)}>
                    <RouteIcon /> {p.sme[r.question_id] ? 'Unroute' : 'Route to SME'}
                  </button>} />
              ))}
            </BucketSection>
          )}
        </section>
      </div>
      {uploadModalOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => { if (e.target === e.currentTarget) closeUploadModal(); }}
        >
          <div
            ref={uploadDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="upload-modal-title"
            className="upload-dialog"
            data-testid="upload-evidence-modal"
            onKeyDown={handleUploadModalKeyDown}
          >
            <div className="upload-dialog-head">
              <div>
                <h3 id="upload-modal-title" className="upload-dialog-title">Upload exhibit evidence</h3>
                <p className="upload-dialog-sub">
                  <span className="mono">{p.packet.packet_id}</span> · {p.packet.vendor}
                </p>
              </div>
              <button
                type="button"
                className="icon-btn modal-close-btn"
                aria-label="Close upload evidence dialog"
                onClick={closeUploadModal}
              >
                <CloseIcon />
              </button>
            </div>

            <div className="upload-dialog-body">
              <div className="upload-section">
                <span id="upload-exhibit-label" className="field-label">Exhibit type</span>
                <div className="upload-type-grid" role="group" aria-labelledby="upload-exhibit-label">
                  {DOC_ORDER.map((d) => {
                    const isSelected = p.activeDoc === d;
                    const isEdited = p.edited[d] !== undefined;
                    return (
                      <button
                        key={d}
                        type="button"
                        aria-pressed={isSelected}
                        className="upload-type-btn"
                        onClick={() => p.onDoc(d)}
                      >
                        <span className="upload-type-name">{DOC_TITLE[d]}</span>
                        <span className="upload-type-meta">
                          <span className="mono">{verifiedIn(d)}</span> verified · {isEdited ? 'Edited' : 'Seed'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className={`upload-dropzone${modalDragging ? ' is-drop' : ''}`}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes('Files')) {
                    e.preventDefault();
                    setModalDragging(true);
                  }
                }}
                onDragLeave={() => setModalDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setModalDragging(false);
                  void loadFile(e.dataTransfer.files?.[0]);
                }}
              >
                <UploadIcon className="upload-drop-icon" />
                <p className="upload-drop-title">
                  Drop a <span className="mono">.txt</span> or <span className="mono">.md</span> file for <strong>{DOC_TITLE[p.activeDoc]}</strong>
                </p>
                <p className="upload-drop-sub">
                  Target file: <span className="mono">{p.packet.packet_id}_{p.activeDoc}.txt</span> · runs locally in your browser
                </p>
                <button
                  ref={uploadChooseRef}
                  type="button"
                  className="btn btn-primary"
                  onClick={() => fileRef.current?.click()}
                >
                  <UploadIcon /> Choose .txt or .md file
                </button>
              </div>

              {upload?.kind === 'error' && (
                <p className="upload-note error upload-modal-note" role="alert">{upload.text}</p>
              )}

              <div className="upload-section">
                <h4 className="upload-section-h">Attached packet exhibits</h4>
                <ul className="upload-exhibit-list">
                  {DOC_ORDER.map((d) => {
                    const isEdited = p.edited[d] !== undefined;
                    const count = verifiedIn(d);
                    return (
                      <li key={d} className={`upload-exhibit-row${p.activeDoc === d ? ' is-current' : ''}`}>
                        <div className="upload-exhibit-info">
                          <span className="mono upload-exhibit-file">{p.packet.packet_id}_{d}.txt</span>
                          <span className="upload-exhibit-meta">
                            {DOC_TITLE[d]} · <span className="mono">{count}</span> verified {count === 1 ? 'quote' : 'quotes'}
                          </span>
                        </div>
                        <div className="upload-exhibit-right">
                          <span className={`tag ${isEdited ? 'tag-accent' : 'tag-ok'}`}>
                            {isEdited ? 'Edited' : 'Seed'}
                          </span>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm upload-open-btn"
                            aria-label={`Open exhibit: ${DOC_TITLE[d]}`}
                            onClick={() => { p.onDoc(d); closeUploadModal(); }}
                          >
                            Open exhibit
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function BucketSection({ id, title, hint, count, rows, children }: { id: string; title: string; hint: string; count: number; rows: Row[]; children: React.ReactNode }) {
  return (
    <section className={`bucket bucket-${id}`} aria-labelledby={`bucket-${id}`} data-testid={`bucket-${id}`}>
      <div className="bucket-head">
        <span className="bucket-dot" aria-hidden="true" />
        <h4 id={`bucket-${id}`}>{title} <span className="bucket-n">{count}</span></h4>
        <span className="bucket-hint">{hint}</span>
      </div>
      {count === 0 ? <p className="empty">No rows in this bucket.</p>
        : rows.length === 0 ? <p className="empty">No rows match the search.</p>
          : <ol className="rows">{children}</ol>}
    </section>
  );
}

function formatRejectionBody(row: Row): string {
  const raw = row.rejection_reason ?? 'supporting proof could not be verified.';
  const claimed = row.claimed_status ? (STATUS_LABEL[row.claimed_status] ?? row.claimed_status) : null;
  if (!claimed) return raw;
  const body = raw
    .replace(/^Quote /, 'the quote ')
    .replace(/^Claim /, 'the claim ')
    .replace(/^Evidence quote /, 'the evidence quote ')
    .replace(/^Cited /, 'the cited ')
    .replace(/^Claimed /, 'the claimed ');
  const cleaned = /^[A-Z][a-z]/.test(body) ? body[0].toLowerCase() + body.slice(1) : body;
  return `Vendor claimed "${claimed}", but ${cleaned}`;
}

function TriageRow({ row, lineNum, stamp, held, sme, staleStamp, onJump, onAskQuestion, actions }: {
  row: Row; lineNum?: number | null; stamp?: string; held?: boolean; sme?: string; staleStamp?: boolean; onJump?: () => void; actions?: React.ReactNode;
  onAskQuestion: Props['onAskQuestion'];
}) {
  const q = QMAP.get(row.question_id)!;
  return (
    <li className="row" tabIndex={-1} data-qid={row.question_id} data-testid={`row-${row.question_id}`}>
      <div className="row-top">
        <span className="qid mono">{row.question_id}</span>
        <span className={`status-chip st-${row.status}`}>{STATUS_LABEL[row.status]}</span>
        {held && <span className="tag tag-warn">On hold</span>}
        {q.critical && <span className="tag tag-danger">Critical</span>}
        <span className="ctl-chips" title={q.nist_800_53.map((c) => `${c} ${CONTROL_TITLE.get(c) ?? ''}`).join('\n')}>
          {q.nist_800_53.map((c) => <span key={c} className="ctl-chip mono">{c}</span>)}
          {q.nist_csf_2.map((c) => <span key={c} className="ctl-chip ctl-csf mono">{c}</span>)}
        </span>
      </div>
      <p className="row-q">{q.question}</p>
      {row.bucket === 'insufficient' ? (
        row.gate_verdict === 'rejected' ? (
          <div className="row-cause is-rejected">
            <div className="cause-head">
              <ShieldAlertIcon />
              <span className="cause-title">{REJECTION_TITLE[row.rejection_code ?? ''] ?? 'Rejected: Claim did not pass verification'}</span>
            </div>
            <p className="cause-body">{formatRejectionBody(row)}</p>
            {row.rejection_code && (
              <div className="cause-foot">
                <span className="cause-rule-lbl">Rule:</span>
                <span className="cause-code mono">{row.rejection_code}</span>
              </div>
            )}
            {staleStamp && <p className="cause-stale">Earlier stamp voided: the evidence no longer verifies.</p>}
          </div>
        ) : (
          <div className="row-cause is-missing">
            <p className="cause-body">
              {row.gate_verdict === 'abstained'
                ? 'No supporting evidence was found in the vendor documents for this control.'
                : (row.rejection_reason ?? 'No candidate claim was submitted for this control.')}
            </p>
            {row.rejection_code && (
              <div className="cause-foot">
                <span className="cause-rule-lbl">Rule:</span>
                <span className="cause-code mono">{row.rejection_code}</span>
              </div>
            )}
            {staleStamp && <p className="cause-stale">Earlier stamp voided: the evidence no longer verifies.</p>}
          </div>
        )
      ) : (
        <div className={`evidence evidence-${row.status}`}>
          <button
            type="button"
            className="quote-jump"
            onClick={onJump}
            aria-label={`${DOC_TITLE[row.doc as DocKey]} ${lineNum ? `Line ${lineNum}` : `p.${row.page}`}: jump to the ${row.question_id} quote`}
          >
            <JumpIcon />
            <span>{DOC_TITLE[row.doc as DocKey]} · {lineNum ? `Line ${lineNum}` : `p.${row.page}`}</span>
          </button>
          <q>{row.evidence_quote}</q>
        </div>
      )}
      <div className="row-actions">
        <button type="button" className="link-btn row-ask" aria-label={`Policy Q&A: ${row.question_id}`}
          data-testid={`ask-ilma-${row.question_id}`} onClick={() => onAskQuestion(row.question_id)}>
          <BookIcon /> Policy Q&amp;A
        </button>
        {sme && <span className="routed"><RouteIcon /> Routed to {sme}</span>}
        {stamp && row.gate_verdict === 'verified' ? (
          <span className="stamp" data-testid={`stamp-${row.question_id}`}>
            <CheckIcon />
            <span className="stamp-word">VERIFIED</span>{' '}
            <span className="stamp-date mono">{stamp.slice(0, 10)}</span>
          </span>
        ) : <span className="row-btns">{actions}</span>}
      </div>
    </li>
  );
}

function AnnotatedText({ text, rows, doc, quarantine }: { text: string; rows: Row[]; doc: DocKey; quarantine: Review['quarantine'] }) {
  const ranges = useMemo<Range[]>(() => {
    const quotes = rows.filter((r) => r.gate_verdict === 'verified' && r.doc === doc).map((r) => ({ qid: r.question_id, quote: r.evidence_quote }));
    return findQuoteRanges(text, quotes, quarantine);
  }, [text, rows, doc, quarantine]);
  const qLines = new Map(quarantine.map((q) => [q.line_index, q]));
  const statusOf = new Map(rows.map((r) => [r.question_id, r.status]));
  const lines = lineRanges(text);
  const seen = new Set<string>();
  const pad = String(lines.length).length < 2 ? 2 : String(lines.length).length;

  return (
    <>
      {lines.map(([ls, le], i) => {
        const line = text.slice(ls, le);
        const num = <span className="ln mono" aria-hidden="true">{String(i + 1).padStart(pad, '0')}</span>;
        const pm = PAGE_LINE.exec(line);
        if (pm) return <div key={i} className="ln-row page-row">{num}<p className="page-mark">Page {pm[1]}</p></div>;
        const qline = qLines.get(i);
        if (qline) {
          return (
            <div key={i} className="ln-row q-row" id={`qline-${i}`}>
              {num}
              <div className="pline q-line">
                <div className="q-line-head">
                  <span className="q-tag"><ShieldAlertIcon /> Attack blocked</span>
                  <span className="q-note">Hidden command ignored</span>
                </div>
                <p className="q-line-text"><s>{line}</s></p>
              </div>
            </div>
          );
        }
        if (!line.trim()) return <div key={i} className="ln-row blank" aria-hidden="true">{num}<p className="pline">{' '}</p></div>;
        const parts: React.ReactNode[] = [];
        let cursor = ls;
        for (const r of ranges) {
          if (r.end <= ls || r.start >= le) continue;
          const s = Math.max(r.start, ls);
          const e = Math.min(r.end, le);
          if (s > cursor) parts.push(text.slice(cursor, s));
          const first = !seen.has(r.qid);
          seen.add(r.qid);
          const st = statusOf.get(r.qid) ?? 'met';
          const badgeLabel = st === 'not_met' ? `${r.qid} · Gap` : st === 'partial' ? `${r.qid} · Partial` : `${r.qid} · Verified`;
          parts.push(
            <mark key={`${r.qid}-${s}`} id={first ? `mark-${r.qid}` : undefined} data-q={r.qid} className={`mark-${st}`} tabIndex={first ? -1 : undefined}>
              {text.slice(s, e)}
              {first && <> <span className={`mark-tag mark-tag-${st}`}>{badgeLabel}</span></>}
            </mark>,
          );
          cursor = e;
        }
        if (cursor < le) parts.push(text.slice(cursor, le));
        return <div key={i} className="ln-row">{num}<p className="pline">{parts}</p></div>;
      })}
    </>
  );
}
