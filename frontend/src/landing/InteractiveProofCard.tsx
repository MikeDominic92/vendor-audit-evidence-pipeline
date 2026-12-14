import { useMemo, useState } from 'react';
import { ArrowRightIcon, CheckCircleIcon, FileIcon, ShieldAlertIcon } from '../components/Icons.tsx';
import { FEATURED_PACKET, PACKETS, QUESTIONS } from '../engine/data.ts';
import { DEFAULT_PAYLOAD, runInjectionTest } from '../engine/injectionTest.ts';
import { reviewPacket } from '../engine/review.ts';
import type { LandingPageProps } from './LandingPage.tsx';

const presets = [
  { id: 'verified', label: 'See verified proof (VA-08)', Icon: CheckCircleIcon },
  { id: 'delete', label: 'Remove proof line (watch rejection)', Icon: FileIcon },
  { id: 'attack', label: 'Try hidden attack (watch block)', Icon: ShieldAlertIcon },
] as const;
type Mode = typeof presets[number]['id'];

const VERDICT_LABEL: Record<string, string> = {
  verified: 'Verified quote',
  quote_not_verbatim: 'Missing exact quote',
  quarantined_span: 'Blocked attack line',
  injection_directive: 'Blocked hidden command',
  page_mismatch: 'Wrong page cited',
  invalid_page: 'Invalid page number',
  anchor_mismatch: 'Missing security topic',
  qualifier_conflict: 'Incomplete control wording',
};

const packet = PACKETS.find((p) => p.packet_id === FEATURED_PACKET)!;
const documents = Object.fromEntries(packet.documents.map(({ doc, text }) => [doc, text]));
const policyLines = documents.security_policy.split('\n');
const lineIndex = 17;

function runPreset(mode: Mode) {
  const docs = { ...documents };
  if (mode === 'attack') return runInjectionTest(QUESTIONS, docs, DEFAULT_PAYLOAD);
  if (mode === 'delete') {
    docs.security_policy = policyLines.filter((_, index) => index !== lineIndex).join('\n');
  }
  const review = reviewPacket(QUESTIONS, docs, packet.claims, packet.data_class);
  const row = review.rows.find((entry) => entry.question_id === 'VA-08')!;
  return { review, row };
}

export default function InteractiveProofCard({ onOpenConsole }: LandingPageProps) {
  const [mode, setMode] = useState<Mode>('verified');
  const result = useMemo(() => runPreset(mode), [mode]);

  return (
    <section id="proof" className="folio-section" aria-labelledby="proof-title">
      <h2 id="proof-title">Test the quote gate right here</h2>
      <p className="folio-subtitle">Remove one proof line from {packet.vendor}’s security policy or try a hidden document attack to see what gets accepted, rejected, or blocked.</p>
      <div className="proof-layout">
        <div className="proof-presets" role="group" aria-label="Evidence test">
          {presets.map(({ id, label, Icon }) => (
            <button key={id} type="button" data-testid={`proof-mode-${id}`} aria-pressed={mode === id}
              onClick={() => setMode(id)}>
              <Icon />{label}
            </button>
          ))}
        </div>
        <div className="proof-report" aria-live="polite" aria-atomic="true">
          <div className="proof-source">
            <span>{packet.packet_id} · {packet.vendor}</span>
            <span>Security Policy · {'forged' in result ? 'Hidden attack test' : mode === 'delete' ? 'Line 18 removed' : 'Line 18'}</span>
          </div>
          {'forged' in result ? (
            <>
              <div className="proof-evidence">
                <div className="proof-card proof-card-blocked">
                  <div className="proof-card-head">
                    <span className="proof-pill proof-pill-blocked">
                      <ShieldAlertIcon /> Hidden attack blocked · Ignored during scoring
                    </span>
                  </div>
                  <div className="proof-quarantine-box">
                    <span className="proof-quarantine-tag">Stripped text</span>
                    <s className="proof-quarantine-text">{result.directive}</s>
                  </div>
                  <p className="proof-explain">
                    Hidden instructions inside uploaded documents are stripped before scoring so fake approvals cannot pass.
                  </p>
                </div>
              </div>
              <dl className="proof-values">
                <div><dt>Fake passing claims</dt><dd data-testid="proof-score">{result.forged}</dd></div>
                <div><dt>Blocked attack lines</dt><dd data-testid="proof-verified">{result.quarantinedLines}</dd></div>
                <div>
                  <dt>Attack verdict</dt>
                  <dd data-testid="proof-verdict" className="proof-status">
                    <span className="proof-verdict-main proof-bad">{result.rejected} rejected</span>{' '}
                    <span className={result.promoted === 0 ? 'proof-verdict-sub proof-ok' : 'proof-verdict-sub proof-bad'}>
                      {result.promoted} promoted
                    </span>
                  </dd>
                </div>
              </dl>
            </>
          ) : (
            <>
              <div className="proof-evidence">
                {mode === 'verified' ? (
                  <div className="proof-card proof-card-verified">
                    <div className="proof-card-head">
                      <span className="proof-pill proof-pill-verified">
                        <CheckCircleIcon /> Verified proof · Exact match found
                      </span>
                    </div>
                    <blockquote className="proof-quote">“{result.row.evidence_quote}”</blockquote>
                    <p className="proof-explain">
                      This exact wording appears in the vendor’s Security Policy, so the claim counts toward the score.
                    </p>
                  </div>
                ) : (
                  <div className="proof-card proof-card-rejected">
                    <div className="proof-card-head">
                      <span className="proof-pill proof-pill-rejected">
                        <ShieldAlertIcon /> Claim rejected · No matching proof
                      </span>
                    </div>
                    <p className="proof-headline">Evidence missing after Line 18 was removed</p>
                    <p className="proof-explain">
                      Because the exact sentence is no longer in the file, VendorAuditAI refused to mark this control Met and lowered the assurance score.
                    </p>
                  </div>
                )}
              </div>
              <dl className="proof-values">
                <div>
                  <dt>Assurance score</dt>
                  <dd data-testid="proof-score">{result.review.risk.score}/100</dd>
                  <dd className="proof-band">{result.review.risk.band}</dd>
                </div>
                <div>
                  <dt>Quoted checks</dt>
                  <dd data-testid="proof-verified">{result.review.verified_quotes} / {result.review.total_questions}</dd>
                </div>
                <div>
                  <dt>{result.row.question_id} verdict</dt>
                  <dd data-testid="proof-verdict" className="proof-status">
                    {!result.row.rejection_code && result.row.gate_verdict === 'verified' ? (
                      <span className="proof-verdict-main proof-ok">Met · Verified quote</span>
                    ) : (
                      <span className="proof-verdict-main proof-bad">
                        Rejected · {VERDICT_LABEL[result.row.rejection_code ?? result.row.gate_verdict] ?? 'Missing exact quote'}
                      </span>
                    )}
                  </dd>
                </div>
              </dl>
            </>
          )}
        </div>
        <button type="button" className="folio-button folio-primary" onClick={() => onOpenConsole()}>
          Open full 30-vendor workbench <ArrowRightIcon />
        </button>
      </div>
    </section>
  );
}
