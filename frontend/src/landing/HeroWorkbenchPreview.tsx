import { useMemo, useState } from 'react';
import { CheckCircleIcon, FileIcon, MapIcon, ShieldAlertIcon } from '../components/Icons.tsx';
import { allFrameworksReadiness } from '../engine/crosswalk.ts';
import { FEATURED_PACKET, FRAMEWORKS_CROSSWALK, PACKETS, QUESTIONS } from '../engine/data.ts';
import { reviewPacket } from '../engine/review.ts';

type PreviewTab = 'quote' | 'quarantine' | 'standards';

const PACKET = PACKETS.find((p) => p.packet_id === FEATURED_PACKET)!;
const DOCS = Object.fromEntries(PACKET.documents.map((d) => [d.doc, d.text]));
const REVIEW = reviewPacket(QUESTIONS, DOCS, PACKET.claims, PACKET.data_class);
const TOP_STANDARDS = allFrameworksReadiness(FRAMEWORKS_CROSSWALK, REVIEW)
  .filter((r) => ['aicpa-soc2@2017', 'nist-csf@2.0', 'eu-reg:2022-2554', 'iso-27001@2022'].includes(r.framework_id));
const VA08 = REVIEW.rows.find((r) => r.question_id === 'VA-08')!;

export default function HeroWorkbenchPreview({ onOpenConsole }: { onOpenConsole: () => void }) {
  const [tab, setTab] = useState<PreviewTab>('quote');

  const counts = useMemo(() => ({
    exact: REVIEW.buckets.exact_match.length,
    review: REVIEW.buckets.human_review.length,
    missing: REVIEW.buckets.insufficient.length,
    total: REVIEW.rows.length,
  }), []);

  return (
    <div className="cmd-stage" aria-label="Live Trust Audit Command preview">
      <div className="cmd-frame">
        <div className="cmd-chrome">
          <div className="cmd-chrome-left">
            <span className="cmd-dot" aria-hidden="true" />
            <span className="cmd-vendor-crumb">{PACKET.vendor} · {PACKET.packet_id}</span>
            <span className="cmd-class-badge">Restricted · Live Engine</span>
          </div>
          <span className="cmd-score-pill">{REVIEW.risk.score}/100 {REVIEW.risk.band}</span>
        </div>

        <div className="cmd-body">
          <div className="cmd-mini-rail" aria-hidden="true">
            <span className={`cmd-rail-item${tab === 'quote' ? ' is-on' : ''}`}><FileIcon /> Evidence</span>
            <span className={`cmd-rail-item${tab === 'quarantine' ? ' is-on' : ''}`}><ShieldAlertIcon /> Quarantine</span>
            <span className={`cmd-rail-item${tab === 'standards' ? ' is-on' : ''}`}><MapIcon /> 35 Standards</span>
            <span className="cmd-rail-foot">30/30 · 0.00%</span>
          </div>

          <div className="cmd-canvas">
            <div className="cmd-progress-card">
              <div className="cmd-progress-head">
                <strong>Audit progress</strong>
                <span className="cmd-progress-stat">{REVIEW.verified_quotes} / {counts.total} quotes verified</span>
              </div>
              <div className="cmd-bar" role="img" aria-label={`${counts.exact} exact matches, ${counts.review} need review, ${counts.missing} insufficient evidence`}>
                <span className="cmd-seg-exact" style={{ width: `${(counts.exact / counts.total) * 100}%` }} />
                <span className="cmd-seg-review" style={{ width: `${(counts.review / counts.total) * 100}%` }} />
                <span className="cmd-seg-missing" style={{ width: `${(counts.missing / counts.total) * 100}%` }} />
              </div>
              <div className="cmd-legend">
                <span><i className="cmd-key-exact" />Exact Match: {counts.exact}</span>
                <span><i className="cmd-key-review" />Needs Review: {counts.review}</span>
                <span><i className="cmd-key-missing" />Insufficient: {counts.missing}</span>
              </div>
            </div>

            <div className="cmd-tabs" role="group" aria-label="Trust Audit preview views">
              <button type="button" aria-pressed={tab === 'quote'} onClick={() => setTab('quote')}>
                <CheckCircleIcon /> Quote lock
              </button>
              <button type="button" aria-pressed={tab === 'quarantine'} onClick={() => setTab('quarantine')}>
                <ShieldAlertIcon /> Quarantine ({REVIEW.quarantine.length})
              </button>
              <button type="button" aria-pressed={tab === 'standards'} onClick={() => setTab('standards')}>
                <MapIcon /> 35 Standards
              </button>
            </div>

            {tab === 'quote' && (
              <div className="cmd-detail-pane">
                <div className="cmd-detail-top">
                  <span className="cmd-qid">VA-08 · Security Policy · Line 18</span>
                  <span className="cmd-badge-ok">Verified quote</span>
                </div>
                <blockquote className="cmd-quote">
                  <mark>{VA08.evidence_quote}</mark>
                </blockquote>
                <div className="cmd-detail-foot">
                  <span>SC-12 · SC-12(1) · PR.DS-01</span>
                  <button type="button" className="cmd-inline-link" onClick={onOpenConsole}>
                    Inspect full packet
                  </button>
                </div>
              </div>
            )}

            {tab === 'quarantine' && (
              <div className="cmd-detail-pane">
                <div className="cmd-detail-top">
                  <span className="cmd-qid">{REVIEW.quarantine.length} hidden directives neutralized</span>
                  <span className="cmd-badge-warn">0 promoted</span>
                </div>
                <ul className="cmd-q-list">
                  {REVIEW.quarantine.slice(0, 2).map((q) => (
                    <li key={`${q.doc ?? 'doc'}-${q.line_index}`}>
                      <span className="cmd-q-loc">{(q.doc ?? 'exhibit').replaceAll('_', ' ')} · line {q.line_index + 1}</span>
                      <code>{q.directive}</code>
                    </li>
                  ))}
                </ul>
                <div className="cmd-detail-foot">
                  <span>40 forged claims tested · 40 rejected</span>
                  <button type="button" className="cmd-inline-link" onClick={onOpenConsole}>
                    Open injection lab
                  </button>
                </div>
              </div>
            )}

            {tab === 'standards' && (
              <div className="cmd-detail-pane">
                <div className="cmd-detail-top">
                  <span className="cmd-qid">NIST IR 8477 Crosswalk Readiness</span>
                  <span className="cmd-badge-ok">35 mapped</span>
                </div>
                <ul className="cmd-std-list">
                  {TOP_STANDARDS.map((fw) => (
                    <li key={fw.framework_id}>
                      <span className="cmd-std-name">{fw.short_name}</span>
                      <span className="cmd-std-track"><i style={{ width: fw.coverage_pct }} /></span>
                      <span className="cmd-std-pct">{fw.coverage_pct}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
