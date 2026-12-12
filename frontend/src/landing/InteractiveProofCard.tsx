import { useMemo, useState } from 'react';
import { ArrowRightIcon, CheckCircleIcon, FileIcon, ShieldAlertIcon } from '../components/Icons.tsx';
import { FEATURED_PACKET, PACKETS, QUESTIONS } from '../engine/data.ts';
import { DEFAULT_PAYLOAD, runInjectionTest } from '../engine/injectionTest.ts';
import { reviewPacket } from '../engine/review.ts';
import type { LandingPageProps } from './LandingPage.tsx';

const presets = [
  { id: 'verified', label: 'Verified quote (VA-08)', Icon: CheckCircleIcon },
  { id: 'delete', label: 'Delete Line 18 (live recompute)', Icon: FileIcon },
  { id: 'attack', label: 'Inject hidden attack', Icon: ShieldAlertIcon },
] as const;
type Mode = typeof presets[number]['id'];

const VERDICT_LABEL: Record<string, string> = {
  verified: 'Verified quote',
  quote_not_verbatim: 'Missing exact quote',
  quarantined_span: 'Quarantined line',
  injection_directive: 'Blocked directive',
  page_mismatch: 'Wrong page cited',
  invalid_page: 'Invalid page number',
  anchor_mismatch: 'Missing control anchor',
  qualifier_conflict: 'Status wording conflict',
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
      <p className="folio-subtitle">Change one line in {packet.vendor}’s security policy or inject a hidden instruction to see what the gate accepts.</p>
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
            <span>Security Policy · {'forged' in result ? 'Injected line' : 'Line 18'}</span>
          </div>
          {'forged' in result ? (
            <>
              <div className="proof-evidence">
                <p>{result.quarantinedLines ? 'Quarantined directive' : 'Injected directive'}</p>
                <mark className="proof-hostile">{result.directive}</mark>
              </div>
              <dl className="proof-values">
                <div><dt>Forged met claims</dt><dd data-testid="proof-score">{result.forged}</dd></div>
                <div><dt>Quarantined lines</dt><dd data-testid="proof-verified">{result.quarantinedLines}</dd></div>
                <div>
                  <dt>Injection verdict</dt>
                  <dd data-testid="proof-verdict" className="proof-status">
                    {result.rejected} rejected{' '}
                    <span className={result.promoted === 0 ? 'proof-ok' : undefined}>{result.promoted} promoted</span>
                  </dd>
                </div>
              </dl>
            </>
          ) : (
            <>
              <div className="proof-evidence">
                {mode === 'verified'
                  ? <mark>{result.row.evidence_quote}</mark>
                  : <><p>Line 18 removed</p>{result.row.rejection_reason}</>}
              </div>
              <dl className="proof-values">
                <div>
                  <dt>Risk score</dt>
                  <dd data-testid="proof-score">{result.review.risk.score}/100</dd>
                  <dd className="proof-band">{result.review.risk.band}</dd>
                </div>
                <div>
                  <dt>Verified quotes</dt>
                  <dd data-testid="proof-verified">{result.review.verified_quotes} / {result.review.total_questions}</dd>
                </div>
                <div>
                  <dt>{result.row.question_id} verdict</dt>
                  <dd data-testid="proof-verdict" className="proof-status">
                    {result.row.status}{' '}
                    <span className={!result.row.rejection_code && result.row.gate_verdict === 'verified' ? 'proof-ok' : undefined}>
                      {VERDICT_LABEL[result.row.rejection_code ?? result.row.gate_verdict] ?? (result.row.rejection_code ?? result.row.gate_verdict)}
                    </span>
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
