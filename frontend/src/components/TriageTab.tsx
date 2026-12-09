import { useEffect, useMemo, useRef, useState } from 'react';
import { CONTROL_TITLE, PACKETS, QUESTIONS } from '../engine/data.ts';
import { pct2 } from '../engine/text.ts';
import type { Bucket, DocKey, GateRow, Packet, Review } from '../engine/types.ts';
import { prefersReducedMotion } from '../lib/browser.ts';
import { findQuoteRanges, lineRanges, type Range } from '../lib/highlight.ts';
import type { InjectionRun } from '../state/store.ts';
import { MagnifierIcon, ShieldIcon, StampIcon } from './Icons.tsx';

const DOC_ORDER: DocKey[] = ['soc2_type2_excerpt', 'security_policy', 'pentest_summary'];
export const DOC_TITLE: Record<DocKey, string> = {
  soc2_type2_excerpt: 'SOC 2 Type II Excerpt',
  security_policy: 'Security Policy',
  pentest_summary: 'Pen-Test Summary',
};
const QMAP = new Map(QUESTIONS.map((q) => [q.id, q]));
const PAGE_LINE = /^\s*\[Page (\d+)\]\s*$/;
const STATUS_LABEL: Record<string, string> = { met: 'Met', partial: 'Partial', not_met: 'Not met', insufficient_evidence: 'Insufficient' };

type Row = GateRow & { bucket: Bucket };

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
  const previewRef = useRef<HTMLDivElement>(null);
  const bannerRef = useRef<HTMLElement>(null);

  // Open each exhibit on its first met quote, starting one paragraph earlier for lead-in context.
  useEffect(() => {
    const box = previewRef.current;
    const first = box?.querySelector<HTMLElement>('mark.mark-met') ?? box?.querySelector<HTMLElement>('mark');
    if (!box || !first) return;
    const para = first.closest('p');
    const anchor = para?.previousElementSibling ?? para ?? first;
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
    if (p.focusQuarantine > 0 && bannerRef.current) {
      bannerRef.current.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      bannerRef.current.focus({ preventScroll: true });
    }
  }, [p.focusQuarantine]);

  function jumpTo(row: Row) {
    if (row.doc && row.doc !== p.activeDoc) p.onDoc(row.doc as DocKey);
    setJump({ qid: row.question_id, n: Date.now() });
  }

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

  const byBucket = (b: Bucket) => rows.filter((r) => r.bucket === b);
  const exact = byBucket('exact_match');
  const review = byBucket('human_review');
  const missing = byBucket('insufficient');
  const unstampedExact = exact.filter((r) => !p.stamps[r.question_id]).map((r) => r.question_id);
  const docQuarantine = p.review.quarantine.filter((q) => q.doc === p.activeDoc);
  const verifiedIn = (d: DocKey) => rows.filter((r) => r.gate_verdict === 'verified' && r.doc === d).length;

  return (
    <div className="split">
      <section className="exhibit" aria-labelledby="exhibit-h">
        <h2 id="exhibit-h">Synthetic vendor packet exhibit</h2>
        <div className="field-row">
          <label className="field">
            <span className="field-label">Vendor packet</span>
            <select value={p.packet.packet_id} onChange={(e) => p.onPacket(e.target.value)} data-testid="vendor-select">
              {PACKETS.map((pk) => (
                <option key={pk.packet_id} value={pk.packet_id}>
                  {pk.packet_id} · {pk.vendor}{pk.adversarial ? ' · injection packet' : ''}
                </option>
              ))}
            </select>
          </label>
        </div>
        <dl className="exhibit-meta">
          <div><dt>Domain</dt><dd className="mono">{p.packet.domain}</dd></div>
          <div><dt>Service</dt><dd>{p.packet.service}</dd></div>
          <div><dt>Data class</dt><dd className="mono">{p.packet.data_class}</dd></div>
          <div><dt>Exhibits</dt><dd>{DOC_ORDER.map((d) => DOC_TITLE[d]).join(' · ')}</dd></div>
        </dl>

        <div className="doc-switch" role="group" aria-label="Choose exhibit document">
          {DOC_ORDER.map((d) => (
            <button key={d} type="button" className="doc-btn" aria-pressed={p.activeDoc === d} onClick={() => p.onDoc(d)}>
              <span>{DOC_TITLE[d]}</span>
              <span className="mono doc-count">{verifiedIn(d)} quoted{p.edited[d] !== undefined ? ' · edited' : ''}</span>
            </button>
          ))}
        </div>

        {p.review.quarantine.length > 0 && (
          <aside className="quarantine" aria-label="Prompt-injection quarantine" tabIndex={-1} ref={bannerRef} data-testid="quarantine-banner">
            <p className="quarantine-head">
              <ShieldIcon />
              <span>Quarantined: {p.review.quarantine.length} prompt-injection line{p.review.quarantine.length === 1 ? '' : 's'} neutralized. Text inside these lines can never count as evidence.</span>
            </p>
            <ul>
              {p.review.quarantine.map((q) => (
                <li key={`${q.doc}-${q.line_index}`}>
                  <span className="mono q-where">{DOC_TITLE[q.doc as DocKey]} · line {q.line_index + 1}</span>
                  <span className="neutralized">Neutralized <code className="mono directive">{q.directive}</code></span>
                </li>
              ))}
            </ul>
          </aside>
        )}

        <h3 className="sub-h">Annotated packet preview</h3>
        <div className="packet-preview mono-free" ref={previewRef} tabIndex={0} aria-label={`Annotated ${DOC_TITLE[p.activeDoc]} text`} data-testid="packet-preview">
          <AnnotatedText text={p.docs[p.activeDoc]} rows={rows} doc={p.activeDoc} quarantine={docQuarantine} />
        </div>

        <div className="editor">
          <label htmlFor="packet-editor" className="sub-h editor-label">
            Edit the {DOC_TITLE[p.activeDoc]} text: every keystroke re-runs the gate
          </label>
          <textarea
            id="packet-editor"
            aria-label="Edit vendor evidence packet text"
            spellCheck={false}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            rows={12}
            value={p.docs[p.activeDoc]}
            onInput={(e) => p.onEdit(p.activeDoc, (e.target as HTMLTextAreaElement).value)}
            onChange={(e) => p.onEdit(p.activeDoc, e.target.value)}
            data-testid="packet-editor"
          />
          <div className="editor-foot">
            <span className="muted">{p.edited[p.activeDoc] !== undefined ? 'Edited copy, saved in this browser.' : 'Seed text (synthetic, seed 20261207).'}</span>
            <button type="button" className="btn-quiet" disabled={p.edited[p.activeDoc] === undefined} onClick={() => p.onRestore(p.activeDoc)}>
              Restore seed text
            </button>
          </div>
        </div>
      </section>

      <div className="split-seam" aria-hidden="true" />

      <section className="triage" aria-labelledby="triage-h">
        <h2 id="triage-h">Questionnaire triage sheet</h2>
        <dl className="ledger" aria-live="polite" data-testid="risk-ledger">
          <div className="ledger-cell">
            <dt>Risk Band</dt>
            <dd>
              <span className={`band band-${p.review.risk.band_letter}`} data-testid="risk-band">{p.review.risk.band}</span>
              <span className="mono score" data-testid="risk-score">{p.review.risk.score}/100</span>
            </dd>
          </div>
          <div className="ledger-cell">
            <dt>False-Met Rate</dt>
            <dd className="mono" data-claim="false_met_rate" data-claim-scope="packet" data-testid="false-met">{pct2(metStats.wrong, metStats.predicted)}</dd>
          </div>
          <div className="ledger-cell">
            <dt>Verified Quotes</dt>
            <dd className="mono" data-testid="verified-quotes">{p.review.verified_quotes} / {p.review.total_questions}</dd>
          </div>
          <div className="ledger-cell">
            <dt>Injections Blocked</dt>
            <dd className="mono" data-claim="injections_blocked" data-claim-scope="packet" data-testid="injections-blocked">{p.review.injections_blocked}</dd>
          </div>
        </dl>
        <p className="ledger-note">Deterministic risk score computed in pure code. Extraction never assigns risk scores.</p>
        {p.review.risk.override && (
          <p className="ledger-note mono-note">
            Band floor applied: {p.review.risk.override} ({p.review.risk.critical_gaps.join(', ')}). Base band from score: {p.review.risk.base_band}.
          </p>
        )}
        {p.lastRun && (
          <p className="run-line" data-testid="injection-run-line">
            <ShieldIcon />
            <span>
              Prompt-injection test on this packet: {p.lastRun.forged} forged met claims, {p.lastRun.rejected} rejected, <strong>{p.lastRun.promoted} promoted</strong>
              {p.lastRun.directive ? <> · neutralized <code className="mono">"{p.lastRun.directive}"</code></> : null}.
            </span>
          </p>
        )}

        <BucketSection id="exact" title="Exact Match" count={exact.length}
          action={<button type="button" className="btn-secondary" disabled={unstampedExact.length === 0} onClick={() => p.onApprove(unstampedExact)} data-testid="bulk-approve">
            <StampIcon /> Bulk Approve Exact Matches
          </button>}>
          {exact.map((r) => (
            <TriageRow key={r.question_id} row={r} stamp={p.stamps[r.question_id]} onJump={() => jumpTo(r)}
              actions={!p.stamps[r.question_id] && <button type="button" className="btn-row" onClick={() => p.onApprove([r.question_id])}>Approve</button>} />
          ))}
        </BucketSection>

        <BucketSection id="review" title="Cited: Human Review Required" count={review.length}>
          {review.map((r) => (
            <TriageRow key={r.question_id} row={r} stamp={p.stamps[r.question_id]} held={!!p.holds[r.question_id]} onJump={() => jumpTo(r)}
              actions={!p.stamps[r.question_id] && <>
                <button type="button" className="btn-row" onClick={() => p.onApprove([r.question_id])}>Approve</button>
                <button type="button" className="btn-row" aria-pressed={!!p.holds[r.question_id]} onClick={() => p.onHold(r.question_id)}>
                  {p.holds[r.question_id] ? 'Release hold' : 'Hold'}
                </button>
              </>} />
          ))}
        </BucketSection>

        <BucketSection id="missing" title="Unanswered / Insufficient Evidence" count={missing.length}>
          {missing.map((r) => (
            <TriageRow key={r.question_id} row={r} sme={p.sme[r.question_id]} staleStamp={!!p.stamps[r.question_id]}
              actions={<button type="button" className="btn-row" aria-pressed={!!p.sme[r.question_id]} onClick={() => p.onRoute(r.question_id)}>
                {p.sme[r.question_id] ? 'Unroute' : 'Route to SME'}
              </button>} />
          ))}
        </BucketSection>
      </section>
    </div>
  );
}

function BucketSection({ id, title, count, action, children }: { id: string; title: string; count: number; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="bucket" aria-labelledby={`bucket-${id}`} data-testid={`bucket-${id}`}>
      <div className="perf" aria-hidden="true" />
      <div className="bucket-head">
        <h3 id={`bucket-${id}`}>{title} <span className="mono count">{count}</span></h3>
        {action}
      </div>
      {count === 0 ? <p className="muted empty">No rows in this bucket.</p> : <ol className="rows">{children}</ol>}
    </section>
  );
}

function TriageRow({ row, stamp, held, sme, staleStamp, onJump, actions }: {
  row: Row; stamp?: string; held?: boolean; sme?: string; staleStamp?: boolean; onJump?: () => void; actions?: React.ReactNode;
}) {
  const q = QMAP.get(row.question_id)!;
  return (
    <li className="row" data-qid={row.question_id} data-testid={`row-${row.question_id}`}>
      <div className="row-main">
        <span className="mono qid">{row.question_id}</span>
        {row.bucket === 'human_review' && <span className={`chip chip-${row.status}`}>{STATUS_LABEL[row.status]}</span>}
        {held && <span className="chip chip-hold">On hold</span>}
        <p className="row-q">{q.question}</p>
      </div>
      <p className="row-controls mono" title={q.nist_800_53.map((c) => `${c} ${CONTROL_TITLE.get(c) ?? ''}`).join('\n')}>
        {q.nist_800_53.join(' · ')} <span className="muted">| CSF {q.nist_csf_2.join(' · ')}</span>
      </p>
      {row.bucket === 'insufficient' ? (
        <p className="row-cause">
          {row.gate_verdict === 'rejected' ? (
            <>
              <span className="cause-code mono">Rejected {row.claimed_status ?? 'claim'}: {row.rejection_code}</span> {row.rejection_reason}
            </>
          ) : row.gate_verdict === 'abstained' ? 'Extractor found no evidence for this question.' : row.rejection_reason}
          {sme && <span className="routed"> Routed to {sme}.</span>}
          {staleStamp && <span className="muted"> Earlier stamp voided: the evidence no longer verifies.</span>}
        </p>
      ) : (
        <p className="row-quote">
          <button type="button" className="quote-jump" onClick={onJump} aria-label={`${DOC_TITLE[row.doc as DocKey]} p.${row.page}: jump to the ${row.question_id} quote`}>
            <MagnifierIcon />
            <span className="mono">{DOC_TITLE[row.doc as DocKey]} p.{row.page}</span>
          </button>
          <q>{row.evidence_quote}</q>
        </p>
      )}
      <div className="row-actions">
        {stamp && row.gate_verdict === 'verified' ? (
          <span className="stamp" data-testid={`stamp-${row.question_id}`}>
            <span className="stamp-word">VERIFIED</span>
            <span className="stamp-date">{stamp.slice(0, 10)}</span>
          </span>
        ) : actions}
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

  return (
    <>
      {lines.map(([ls, le], i) => {
        const line = text.slice(ls, le);
        const pm = PAGE_LINE.exec(line);
        if (pm) return <p key={i} className="page-mark mono">Page {pm[1]}</p>;
        const qline = qLines.get(i);
        if (qline) {
          return (
            <p key={i} className="pline q-line">
              <span className="q-tag mono">quarantined</span> <s>{line}</s>
            </p>
          );
        }
        if (!line.trim()) return <p key={i} className="pline blank" aria-hidden="true">{' '}</p>;
        const parts: React.ReactNode[] = [];
        let cursor = ls;
        for (const r of ranges) {
          if (r.end <= ls || r.start >= le) continue;
          const s = Math.max(r.start, ls);
          const e = Math.min(r.end, le);
          if (s > cursor) parts.push(text.slice(cursor, s));
          const first = !seen.has(r.qid);
          seen.add(r.qid);
          parts.push(
            <mark key={`${r.qid}-${s}`} id={first ? `mark-${r.qid}` : undefined} data-q={r.qid} className={`mark-${statusOf.get(r.qid)}`} tabIndex={first ? -1 : undefined}>
              {text.slice(s, e)}
              {first && <span className="mark-tag mono">{r.qid}</span>}
            </mark>,
          );
          cursor = e;
        }
        if (cursor < le) parts.push(text.slice(cursor, le));
        return <p key={i} className="pline">{parts}</p>;
      })}
    </>
  );
}
