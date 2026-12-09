import { useMemo, useState } from 'react';
import { CONTROL_TITLE, CROSSWALK, QUESTIONS } from '../engine/data.ts';
import { labelToOscalId } from '../engine/ids.ts';
import { asciiLower } from '../engine/text.ts';
import { DownloadIcon } from './Icons.tsx';

export function OscalTab({ vendorLabel, onDownload }: { vendorLabel: string; onDownload: () => void }) {
  const [query, setQuery] = useState('');
  const rows = useMemo(() => {
    const q = asciiLower(query.trim());
    if (!q) return QUESTIONS;
    return QUESTIONS.filter((x) =>
      asciiLower([x.id, x.domain, x.question, x.iso_42001, ...x.nist_800_53, ...x.nist_csf_2, ...x.soc2_tsc, ...x.nist_800_53.map(labelToOscalId)].join(' ')).includes(q),
    );
  }, [query]);
  return (
    <div className="panel-body">
      <div className="panel-head">
        <h2>NIST OSCAL map</h2>
        <p className="muted">Forty self-authored questions mapped to NIST SP 800-53 Rev 5 (oscal-content v1.2.1 catalog labels) and NIST CSF 2.0 subcategories. Control text is not reproduced; identifiers only.</p>
      </div>
      <div className="toolbar">
        <label className="field search">
          <span className="field-label">Search questions or control IDs</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="IA-13, PR.AA-03, encryption" autoComplete="off" spellCheck={false} data-testid="oscal-search" />
        </label>
        <button type="button" className="btn-secondary" onClick={onDownload} data-testid="download-oscal">
          <DownloadIcon /> Download OSCAL 1.2.1 Assessment Results (.json)
        </button>
      </div>
      <p className="muted small-note">Assessment results export for {vendorLabel}, built from the current gate output (including your edits).</p>
      <p className="mono batch-line" aria-live="polite">{rows.length} of 40 questions shown</p>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Question to control mapping table">
        <table className="ledger-table map-table">
          <thead>
            <tr>
              <th scope="col">ID</th>
              <th scope="col">Question</th>
              <th scope="col">SP 800-53 Rev 5</th>
              <th scope="col">CSF 2.0</th>
              <th scope="col">SOC 2</th>
              <th scope="col">ISO/IEC 42001</th>
              <th scope="col" className="num">Weight</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((q) => (
              <tr key={q.id}>
                <td className="mono">{q.id}</td>
                <td><span className="q-domain">{q.domain}</span>{q.question}{q.critical && <span className="chip chip-crit">critical</span>}</td>
                <td className="mono">{q.nist_800_53.map((c) => <span key={c} className="ctl-id" title={CONTROL_TITLE.get(c)}>{c} <span className="muted">{labelToOscalId(c)}</span></span>)}</td>
                <td className="mono">{q.nist_csf_2.join(' ')}</td>
                <td className="mono">{q.soc2_tsc.join(' ')}</td>
                <td>{q.iso_42001}</td>
                <td className="mono num">{q.weight}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="perf" aria-hidden="true" />
      <h3>SOC 2 CC1 to CC9 against ISO/IEC 42001</h3>
      <p className="muted">Practitioner crosswalk: roughly {CROSSWALK.evidence_reuse_estimate} of SOC 2 evidence carries into an ISO/IEC 42001 audit. Criteria are cited by identifier; descriptions are our own words.</p>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="SOC 2 to ISO 42001 crosswalk table">
        <table className="ledger-table">
          <thead>
            <tr><th scope="col">SOC 2</th><th scope="col">Theme</th><th scope="col">ISO/IEC 42001</th><th scope="col">Reuse</th><th scope="col">Note</th></tr>
          </thead>
          <tbody>
            {CROSSWALK.rows.map((r) => (
              <tr key={r.soc2}>
                <td className="mono">{r.soc2}</td><td>{r.theme}</td><td>{r.iso_42001}</td>
                <td><span className={`chip chip-reuse-${r.reuse.toLowerCase()}`}>{r.reuse}</span></td><td>{r.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="two-col">
        <section aria-labelledby="zero-h">
          <h3 id="zero-h">Zero-reuse AI controls (Annex A)</h3>
          <ul className="plain-list">
            {CROSSWALK.zero_reuse_annex_a.map((z) => (
              <li key={z.control}><span className="mono">{z.control}</span> {z.title}: {z.why}</li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="aicpa-h">
          <h3 id="aicpa-h">AICPA 2027 AI points of focus: watch list</h3>
          <p className="muted">{CROSSWALK.aicpa_2027_watch_list.status}</p>
          <ol className="plain-list numbered">
            {CROSSWALK.aicpa_2027_watch_list.points.map((pt) => <li key={pt}>{pt}</li>)}
          </ol>
        </section>
      </div>
    </div>
  );
}
