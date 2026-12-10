import { useMemo, useState } from 'react';
import { CONTROL_TITLE, CROSSWALK, QUESTIONS } from '../engine/data.ts';
import { labelToOscalId } from '../engine/ids.ts';
import { assessmentResults } from '../engine/oscal.ts';
import { asciiLower } from '../engine/text.ts';
import type { Packet, Review, Status } from '../engine/types.ts';
import { copyText } from '../lib/browser.ts';
import { CheckIcon, CopyIcon, DownloadIcon, SearchIcon } from './Icons.tsx';
import { JsonView } from './JsonView.tsx';
import { Meter } from './Viz.tsx';

const FUNCTIONS: { code: string; name: string; blurb: string }[] = [
  { code: 'GV', name: 'Govern', blurb: 'Strategy, policy, supply chain oversight' },
  { code: 'ID', name: 'Identify', blurb: 'Assets, risk assessment, improvement' },
  { code: 'PR', name: 'Protect', blurb: 'Access, data security, platform hygiene' },
  { code: 'DE', name: 'Detect', blurb: 'Continuous monitoring, adverse events' },
  { code: 'RS', name: 'Respond', blurb: 'Incident management and reporting' },
  { code: 'RC', name: 'Recover', blurb: 'Restoration and recovery communication' },
];
const STATUS_LABEL: Record<Status, string> = { met: 'Met', partial: 'Partial', not_met: 'Not met', insufficient_evidence: 'Insufficient' };

interface Props {
  packet: Packet;
  review: Review;
  onDownload: (json: string) => void;
}

export function OscalTab({ packet, review, onDownload }: Props) {
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');
  const json = useMemo(() => JSON.stringify(assessmentResults(QUESTIONS, packet, review), null, 2) + '\n', [packet, review]);
  const statusOf = useMemo(() => new Map(review.rows.map((r) => [r.question_id, r.status])), [review]);

  const fnStats = useMemo(() => FUNCTIONS.map((f) => {
    const qs = QUESTIONS.filter((q) => q.nist_csf_2.some((c) => c.startsWith(`${f.code}.`)));
    const met = qs.filter((q) => statusOf.get(q.id) === 'met').length;
    const partial = qs.filter((q) => statusOf.get(q.id) === 'partial').length;
    const subs = new Set(qs.flatMap((q) => q.nist_csf_2.filter((c) => c.startsWith(`${f.code}.`))));
    return { ...f, mapped: qs.length, met, partial, gaps: qs.length - met - partial, subs: subs.size };
  }), [statusOf]);

  const rows = useMemo(() => {
    const q = asciiLower(query.trim());
    if (!q) return QUESTIONS;
    return QUESTIONS.filter((x) =>
      asciiLower([x.id, x.domain, x.question, x.iso_42001, ...x.nist_800_53, ...x.nist_csf_2, ...x.soc2_tsc, ...x.nist_800_53.map(labelToOscalId)].join(' ')).includes(q),
    );
  }, [query]);

  return (
    <div className="tab-page">
      <div className="page-head">
        <div className="page-title">
          <p className="eyebrow">NIST OSCAL Map · {packet.packet_id}</p>
          <h2>Control crosswalk and OSCAL 1.2.1 export</h2>
          <p className="page-sub">Forty self-authored questions mapped to NIST SP 800-53 Rev 5 (oscal-content v1.2.1 catalog labels) and NIST CSF 2.0 subcategories. Identifiers only; control text is not reproduced.</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn btn-primary" onClick={() => onDownload(json)} data-testid="download-oscal">
            <DownloadIcon /> Download OSCAL 1.2.1 (.json)
          </button>
        </div>
      </div>

      <div className="fn-grid" role="list" aria-label="NIST CSF 2.0 function coverage">
        {fnStats.map((f) => (
          <section key={f.code} className="card fn-card" role="listitem" aria-label={`${f.name}: ${f.met} of ${f.mapped} mapped questions met`}>
            <div className="fn-head">
              <span className={`fn-code mono fn-${f.code.toLowerCase()}`}>{f.code}</span>
              <h3 className="fn-name">{f.name}</h3>
            </div>
            <p className="fn-value"><span className="mono">{f.mapped ? Math.round((f.met / f.mapped) * 100) : 0}%</span><span className="kpi-unit">met</span></p>
            <Meter ratio={f.mapped ? f.met / f.mapped : 0} tone="exact" />
            <p className="fn-meta">{f.mapped} mapped · {f.met} met · {f.partial} partial · {f.gaps} gaps</p>
            <p className="fn-blurb">{f.blurb} · {f.subs} subcategories</p>
          </section>
        ))}
      </div>

      <section className="card table-card" aria-labelledby="map-h">
        <div className="card-head">
          <div>
            <h3 id="map-h" className="card-title">SP 800-53 Rev 5 to CSF 2.0 mapping</h3>
            <p className="card-sub" aria-live="polite">{rows.length} of 40 questions · live status for {packet.vendor}</p>
          </div>
          <label className="search-field">
            <SearchIcon />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="IA-13, PR.AA-03, encryption" aria-label="Search questions or control IDs" autoComplete="off" spellCheck={false} data-testid="oscal-search" />
          </label>
        </div>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Question to control mapping table">
          <table className="data-table map-table">
            <thead>
              <tr>
                <th scope="col">ID</th>
                <th scope="col">Question</th>
                <th scope="col">SP 800-53 Rev 5</th>
                <th scope="col">CSF 2.0</th>
                <th scope="col">SOC 2</th>
                <th scope="col">ISO/IEC 42001</th>
                <th scope="col">Status</th>
                <th scope="col" className="num">Weight</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((q) => {
                const st = statusOf.get(q.id) ?? 'insufficient_evidence';
                return (
                  <tr key={q.id}>
                    <td className="mono">{q.id}</td>
                    <td className="cell-q"><span className="q-domain">{q.domain}</span>{q.question}{q.critical && <span className="tag tag-danger">Critical</span>}</td>
                    <td>{q.nist_800_53.map((c) => <span key={c} className="ctl-id" title={CONTROL_TITLE.get(c)}><span className="mono">{c}</span> <span className="mono ctl-oscal">{labelToOscalId(c)}</span></span>)}</td>
                    <td><span className="chip-row">{q.nist_csf_2.map((c) => <span key={c} className="ctl-chip ctl-csf mono">{c}</span>)}</span></td>
                    <td className="mono">{q.soc2_tsc.join(' ')}</td>
                    <td className="cell-iso">{q.iso_42001}</td>
                    <td><span className={`status-chip st-${st}`}>{STATUS_LABEL[st]}</span></td>
                    <td className="mono num">{q.weight}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card code-card" aria-labelledby="oscal-json-h">
        <div className="card-head">
          <div>
            <h3 id="oscal-json-h" className="card-title">OSCAL 1.2.1 assessment-results</h3>
            <p className="card-sub">Built from the current gate output for {packet.vendor} (including your edits) · {(json.length / 1024).toFixed(1)} KB</p>
          </div>
          <div className="head-actions">
            <button type="button" className="btn btn-ghost btn-sm" data-testid="copy-oscal" onClick={async () => setCopied((await copyText(json)) ? 'ok' : 'fail')}>
              {copied === 'ok' ? <CheckIcon /> : <CopyIcon />} {copied === 'ok' ? 'Copied to clipboard' : 'Copy JSON'}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onDownload(json)}>
              <DownloadIcon /> Download .json
            </button>
          </div>
        </div>
        {copied === 'fail' && <p className="upload-note error" role="status">Copy blocked by the browser: select the JSON below.</p>}
        <JsonView json={json} label="OSCAL assessment results JSON" testId="oscal-json" />
      </section>

      <section className="card" aria-labelledby="xw-h">
        <div className="card-head">
          <div>
            <h3 id="xw-h" className="card-title">SOC 2 CC1 to CC9 against ISO/IEC 42001</h3>
            <p className="card-sub">Practitioner crosswalk: roughly {CROSSWALK.evidence_reuse_estimate} of SOC 2 evidence carries into an ISO/IEC 42001 audit. Criteria are cited by identifier; descriptions are our own words.</p>
          </div>
        </div>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="SOC 2 to ISO 42001 crosswalk table">
          <table className="data-table">
            <thead>
              <tr><th scope="col">SOC 2</th><th scope="col">Theme</th><th scope="col">ISO/IEC 42001</th><th scope="col">Reuse</th><th scope="col">Note</th></tr>
            </thead>
            <tbody>
              {CROSSWALK.rows.map((r) => (
                <tr key={r.soc2}>
                  <td className="mono">{r.soc2}</td><td>{r.theme}</td><td>{r.iso_42001}</td>
                  <td><span className={`tag reuse-${r.reuse.toLowerCase()}`}>{r.reuse}</span></td><td className="cell-note">{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="two-col">
          <section aria-labelledby="zero-h" className="inset-block">
            <h4 id="zero-h">Zero-reuse AI controls (Annex A)</h4>
            <ul className="plain-list">
              {CROSSWALK.zero_reuse_annex_a.map((z) => (
                <li key={z.control}><span className="mono">{z.control}</span> {z.title}: {z.why}</li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="aicpa-h" className="inset-block">
            <h4 id="aicpa-h">AICPA 2027 AI points of focus: watch list</h4>
            <p className="card-sub">{CROSSWALK.aicpa_2027_watch_list.status}</p>
            <ol className="plain-list numbered">
              {CROSSWALK.aicpa_2027_watch_list.points.map((pt) => <li key={pt}>{pt}</li>)}
            </ol>
          </section>
        </div>
      </section>
    </div>
  );
}
