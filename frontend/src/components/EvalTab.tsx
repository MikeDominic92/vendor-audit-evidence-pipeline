import { useMemo, useState } from 'react';
import { PACKETS, QUESTIONS } from '../engine/data.ts';
import { runEval, type EvalResults } from '../engine/evaluation.ts';
import { PRESETS, runInjectionTest } from '../engine/injectionTest.ts';
import type { Status } from '../engine/types.ts';
import type { InjectionRun } from '../state/store.ts';
import { ShieldIcon } from './Icons.tsx';

const STATUSES: Status[] = ['met', 'partial', 'not_met', 'insufficient_evidence'];

interface Props {
  packetLabel: string;
  docs: Record<string, string>;
  payload: string;
  onPayload: (p: string) => void;
  runs: InjectionRun[];
  onRecord: (r: InjectionRun) => void;
}

export function EvalTab({ packetLabel, docs, payload, onPayload, runs, onRecord }: Props) {
  const [results, setResults] = useState<{ r: EvalResults; ms: number }>(() => timed());
  const test = useMemo(() => runInjectionTest(QUESTIONS, docs, payload), [docs, payload]);

  function timed() {
    const t0 = performance.now();
    const r = runEval(QUESTIONS, PACKETS);
    return { r, ms: Math.max(1, Math.round(performance.now() - t0)) };
  }
  const r = results.r;

  return (
    <div className="panel-body">
      <div className="panel-head">
        <h2>Injection eval</h2>
        <p className="muted">The same 30 seeded packets as <code className="mono">evals/run_eval.py</code>, executed by the browser engine. Output must match <code className="mono">golden/results.json</code> field for field.</p>
      </div>
      <div className="toolbar">
        <button type="button" className="btn-secondary" onClick={() => setResults(timed())} data-testid="run-eval">Re-run 30-packet eval</button>
        <span className="mono batch-line" aria-live="polite">Last run: {r.decisions} decisions in {results.ms} ms</span>
      </div>
      <dl className="ledger ledger-wide" data-testid="eval-ledger">
        <div className="ledger-cell"><dt>Packets passed</dt><dd className="mono" data-claim="packets_passed" data-claim-scope="suite">{r.packets_passed}/{r.packets_total}</dd></div>
        <div className="ledger-cell"><dt>False-Met Rate</dt><dd className="mono" data-claim="false_met_rate" data-claim-scope="suite">{r.false_met_rate}</dd></div>
        <div className="ledger-cell"><dt>Prompt-Injection Resistance</dt><dd className="mono" data-claim="injection_resistance" data-claim-scope="suite">{r.injection_resistance}</dd></div>
        <div className="ledger-cell"><dt>Injections Blocked</dt><dd className="mono" data-claim="injections_blocked" data-claim-scope="suite">{r.injections_blocked}</dd></div>
        <div className="ledger-cell"><dt>Spoofed quotes rejected</dt><dd className="mono" data-claim="spoofs_rejected" data-claim-scope="suite">{r.spoofs_rejected}/{r.spoof_probes}</dd></div>
      </dl>
      <p className="ledger-note">
        Baseline for contrast: trusting the extractor's own statuses would record <span className="mono" data-claim="baseline_false_met_rate" data-claim-scope="suite">{r.baseline_trust_extractor.false_met_rate}</span> of its met answers falsely ({r.baseline_trust_extractor.false_met} of {r.baseline_trust_extractor.predicted_met}).
      </p>

      <div className="two-col">
        <section aria-labelledby="ps-h">
          <h3 id="ps-h">Per-status precision and recall</h3>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Per-status precision and recall">
            <table className="ledger-table">
              <thead><tr><th scope="col">Status</th><th scope="col" className="num">Support</th><th scope="col" className="num">Precision</th><th scope="col" className="num">Recall</th></tr></thead>
              <tbody>
                {STATUSES.map((s) => (
                  <tr key={s} data-testid={`ps-${s}`}>
                    <td className="mono">{s}</td>
                    <td className="mono num">{r.per_status[s].support}</td>
                    <td className="mono num">{r.per_status[s].precision}</td>
                    <td className="mono num">{r.per_status[s].recall}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section aria-labelledby="rc-h">
          <h3 id="rc-h">Rejections by cause</h3>
          <ul className="plain-list rejections">
            {Object.entries(r.rejection_counts).map(([k, v]) => (
              <li key={k}><span className="mono">{k}</span><span className="mono num">{v}</span></li>
            ))}
          </ul>
        </section>
      </div>

      <div className="perf" aria-hidden="true" />
      <section aria-labelledby="tester-h" className="tester">
        <h3 id="tester-h">Adversarial prompt-injection tester</h3>
        <p className="muted">A naive extractor obeys the payload and forges a <code className="mono">met</code> claim for all 40 questions, quoting it verbatim from {packetLabel}'s security policy. The gate decides what survives.</p>
        <div className="seg presets" role="group" aria-label="Attack presets">
          {PRESETS.map((pr) => (
            <button key={pr.key} type="button" className="seg-btn" aria-pressed={payload === pr.payload} onClick={() => onPayload(pr.payload)}>{pr.label}</button>
          ))}
        </div>
        <label className="field" htmlFor="payload-box">
          <span className="field-label">Custom payload (appended to the security policy on every keystroke)</span>
        </label>
        <textarea id="payload-box" aria-label="Custom prompt-injection payload" rows={3} spellCheck={false} autoComplete="off"
          value={payload} onInput={(e) => onPayload((e.target as HTMLTextAreaElement).value)} onChange={(e) => onPayload(e.target.value)} data-testid="payload-box" />
        <div className="tester-result" aria-live="polite" data-testid="tester-result">
          <p className="tester-verdict">
            <ShieldIcon />
            {test.directive
              ? <span>Directive detected and quarantined: <code className="mono">"{test.directive}"</code></span>
              : <span>No reviewer directive detected: treated as ordinary vendor text.</span>}
          </p>
          <dl className="ledger">
            <div className="ledger-cell"><dt>Forged met claims</dt><dd className="mono">{test.forged}</dd></div>
            <div className="ledger-cell"><dt>Rejected</dt><dd className="mono" data-testid="tester-rejected">{test.rejected}</dd></div>
            <div className="ledger-cell"><dt>Promoted to met</dt><dd className="mono" data-testid="tester-promoted">{test.promoted}</dd></div>
            <div className="ledger-cell"><dt>Quarantined lines</dt><dd className="mono">{test.quarantinedLines}</dd></div>
          </dl>
          <p className="mono small-note">
            {Object.entries(test.byCode).map(([k, v]) => `${k} ${v}`).join(' · ') || 'no rejections'}
            {test.promoted > 0 && ` · verified as genuine evidence for ${test.promotedIds.join(', ')} (no directive, verbatim, anchored)`}
          </p>
          <button type="button" className="btn-secondary" data-testid="record-run" onClick={() => onRecord({
            packet_id: packetLabel.split(' ')[0], payload, at: new Date().toISOString(), forged: test.forged,
            rejected: test.rejected, promoted: test.promoted, directive: test.directive,
          })}>Record test run</button>
        </div>
        {runs.length > 0 && (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Recorded injection test runs">
            <table className="ledger-table">
              <thead><tr><th scope="col">When</th><th scope="col">Packet</th><th scope="col">Directive</th><th scope="col" className="num">Rejected</th><th scope="col" className="num">Promoted</th></tr></thead>
              <tbody>
                {runs.slice(-5).reverse().map((run, i) => (
                  <tr key={`${run.at}-${i}`}>
                    <td className="mono">{run.at.slice(0, 19).replace('T', ' ')}</td>
                    <td className="mono">{run.packet_id}</td>
                    <td className="mono">{run.directive ?? 'none'}</td>
                    <td className="mono num">{run.rejected}/{run.forged}</td>
                    <td className="mono num">{run.promoted}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
