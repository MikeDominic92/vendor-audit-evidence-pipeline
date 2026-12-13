import { useMemo, useState } from 'react';
import { allFrameworksReadiness, composeCrosswalk, IR8477_RELATIONS } from '../engine/crosswalk.ts';
import { CONTROL_TITLE, CROSSWALK, FRAMEWORKS, FRAMEWORKS_CROSSWALK, QUESTIONS } from '../engine/data.ts';
import { labelToOscalId } from '../engine/ids.ts';
import { assessmentResults } from '../engine/oscal.ts';
import { asciiLower } from '../engine/text.ts';
import type { ComposedEdge, EditionBinding, FrameworkReadiness, IR8477Relation, LicenceRing, Packet, Review, Status } from '../engine/types.ts';
import { copyText } from '../lib/browser.ts';
import {
  BookIcon, CheckCircleIcon, CheckIcon, CopyIcon, DownloadIcon, FlowIcon, JumpIcon, MapIcon, SearchIcon, ShieldAlertIcon, ShieldIcon,
} from './Icons.tsx';
import { JsonView } from './JsonView.tsx';
import { Kpi, Meter } from './Viz.tsx';
import '../styles/crosswalk.css';

const FUNCTIONS: { code: string; name: string; blurb: string }[] = [
  { code: 'GV', name: 'Govern', blurb: 'Strategy, policy, supply chain oversight' },
  { code: 'ID', name: 'Identify', blurb: 'Assets, risk assessment, improvement' },
  { code: 'PR', name: 'Protect', blurb: 'Access, data security, platform hygiene' },
  { code: 'DE', name: 'Detect', blurb: 'Continuous monitoring, adverse events' },
  { code: 'RS', name: 'Respond', blurb: 'Incident management and reporting' },
  { code: 'RC', name: 'Recover', blurb: 'Restoration and recovery communication' },
];
const STATUS_LABEL: Record<Status, string> = { met: 'Met', partial: 'Partial', not_met: 'Not met', insufficient_evidence: 'Insufficient' };

function readinessTone(pct: number): 'exact' | 'review' | 'missing' {
  if (pct >= 70) return 'exact';
  if (pct >= 40) return 'review';
  return 'missing';
}

interface Props {
  packet: Packet;
  review: Review;
  onDownload: (json: string) => void;
  selectedFramework?: string;
  onSelectFramework?: (id: string) => void;
  onAskFramework?: (frameworkId: string) => void;
}

export function OscalTab({ packet, review, onDownload, ...frameworkProps }: Props) {
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');
  const json = useMemo(() => JSON.stringify(assessmentResults(QUESTIONS, packet, review), null, 2) + '\n', [packet, review]);
  const statusOf = useMemo(() => new Map(review.rows.map((r) => [r.question_id, r.status])), [review]);

  const fnStats = useMemo(() => FUNCTIONS.map((f) => {
    const qs = QUESTIONS.filter((q) => q.nist_csf_2.some((c) => c.startsWith(`${f.code}.`)));
    const met = qs.filter((q) => statusOf.get(q.id) === 'met').length;
    const partial = qs.filter((q) => statusOf.get(q.id) === 'partial').length;
    const subs = new Set(qs.flatMap((q) => q.nist_csf_2.filter((c) => c.startsWith(`${f.code}.`))));
    const pct = qs.length ? Math.round((met / qs.length) * 100) : 0;
    return { ...f, mapped: qs.length, met, partial, gaps: qs.length - met - partial, subs: subs.size, pct };
  }), [statusOf]);

  const rows = useMemo(() => {
    const q = asciiLower(query.trim());
    if (!q) return QUESTIONS;
    return QUESTIONS.filter((x) =>
      asciiLower([x.id, x.domain, x.question, x.iso_42001, ...x.nist_800_53, ...x.nist_csf_2, ...x.soc2_tsc, ...x.nist_800_53.map(labelToOscalId)].join(' ')).includes(q),
    );
  }, [query]);

  return (
    <div className="tab-page oscal-page">
      <div className="page-head">
        <div className="page-title">
          <p className="eyebrow">NIST OSCAL Map · {packet.packet_id}</p>
          <h2>Control crosswalk and OSCAL 1.2.1 export</h2>
          <p className="page-sub">Forty audit checks mapped to NIST SP 800-53 Rev 5 controls and NIST CSF 2.0 (Cybersecurity Framework) categories, exported in OSCAL 1.2.1 (Open Security Controls Assessment Language, a machine-readable audit file). Identifiers only; standard text is not reproduced.</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn btn-primary" onClick={() => onDownload(json)} data-testid="download-oscal">
            <DownloadIcon /> Download OSCAL 1.2.1 (.json)
          </button>
        </div>
      </div>

      <div className="fn-grid" role="list" aria-label="NIST CSF 2.0 function coverage">
        {fnStats.map((f) => {
          const tone = readinessTone(f.pct);
          return (
            <section
              key={f.code}
              className={`card fn-card fn-tone-${tone}`}
              role="listitem"
              aria-label={`${f.name}: ${f.met} of ${f.mapped} mapped questions met`}
            >
              <div className="fn-head">
                <span className={`fn-code mono fn-${f.code.toLowerCase()}`}>{f.code}</span>
                <h3 className="fn-name">{f.name}</h3>
              </div>
              <div className="fn-score-row">
                <p className="fn-value">
                  <span className="mono">{f.pct}%</span>
                  <span className="kpi-unit">met</span>
                </p>
                <span className="mono fn-ratio">{f.met}/{f.mapped}</span>
              </div>
              <Meter ratio={f.mapped ? f.met / f.mapped : 0} tone={tone} />
              <div className="fn-foot">
                <p className="fn-meta">
                  <strong>{f.met} of {f.mapped} met</strong>
                  <span aria-hidden="true"> · </span>
                  <span className={f.gaps > 0 ? 'fn-gaps-warn' : 'fn-gaps-ok'}>
                    {f.gaps} {f.gaps === 1 ? 'gap' : 'gaps'}
                  </span>
                  {f.partial > 0 && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span>{f.partial} partial</span>
                    </>
                  )}
                </p>
                <p className="fn-blurb">{f.blurb} · {f.subs} subcategories</p>
              </div>
            </section>
          );
        })}
      </div>

      <CrosswalkExplorer packet={packet} review={review} {...frameworkProps} />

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

const FAMILIES = ['All', ...new Set(FRAMEWORKS.map((f) => f.family))];
const FAMILY_COUNTS = new Map(
  FAMILIES.map((name) => [name, name === 'All' ? FRAMEWORKS.length : FRAMEWORKS.filter((f) => f.family === name).length]),
);
const BASELINE_COUNT = FRAMEWORKS.filter((f) => f.baseline).length;
const POINTER_COUNT = FRAMEWORKS.filter((f) => f.licence_ring === 'pointers').length;
const LICENCES: Record<LicenceRing, string> = {
  open: 'Open', conditional: 'Conditional', 'conditional-sa': 'Conditional SA', pointers: 'Pointer-only',
};
const SYMBOLS: Record<ComposedEdge['composed_relation'], string> = {
  equal: '≡', subset_of: '⊆', superset_of: '⊇', intersects_with: '∩', no_relationship: '∅', unknown: '?',
};

function CrosswalkExplorer({ packet, review, selectedFramework, onSelectFramework, onAskFramework }: Omit<Props, 'onDownload'>) {
  const [localId, setLocalId] = useState('nist-sp800-53@r5');
  const [family, setFamily] = useState('All');
  const [search, setSearch] = useState('');
  const readiness = useMemo(() => allFrameworksReadiness(FRAMEWORKS_CROSSWALK, review, true), [review]);
  const active = readiness.find((r) => r.framework_id === (selectedFramework ?? localId)) ?? readiness[0];
  const activeTone = readinessTone(active.coverage_tenths / 10);
  const query = asciiLower(search.trim());
  const visible = readiness.filter((r) =>
    (family === 'All' || r.family === family) &&
    asciiLower([r.short_name, r.framework_id, r.title, r.family, r.jurisdiction].join(' ')).includes(query),
  );

  return (
    <section className="crosswalk" data-testid="crosswalk-35-section" aria-labelledby="crosswalk-h">
      <header className="cw-section-head">
        <div>
          <h3 id="crosswalk-h">{FRAMEWORKS.length}-framework <span>clean-room</span> crosswalk explorer</h3>
          <p className="cw-section-sub">Live control readiness, edition bindings, and IR 8477 mappings for {packet.vendor} across 35 global standards, including SOC 2, ISO/IEC 42001, and DORA (European Union Digital Operational Resilience Act).</p>
        </div>
        <div className="cw-links">
          <a href="#ir8477-composer" className="link-btn">Compare frameworks</a>
          <a href="#map-h" className="link-btn">View {QUESTIONS.length} questions</a>
        </div>
      </header>

      <div className="kpi-grid cw-kpi-grid">
        <Kpi label="35 Frameworks" icon={<MapIcon />} foot={`${BASELINE_COUNT} baseline + ${FRAMEWORKS.length - BASELINE_COUNT} expanded`}>
          <p className="kpi-value">
            <span className="mono">{FRAMEWORKS.length}</span>
            <span className="kpi-unit">standards</span>
          </p>
        </Kpi>
        <Kpi label="IR 8477 Mapped Edges" icon={<FlowIcon />} foot={`${QUESTIONS.length} questions · ${IR8477_RELATIONS.length} relations`}>
          <p className="kpi-value">
            <span className="mono">{FRAMEWORKS_CROSSWALK.mappings.length}</span>
            <span className="kpi-unit">edges</span>
          </p>
        </Kpi>
        <Kpi
          label="Active Framework Coverage"
          className="cw-kpi-active"
          icon={<ShieldIcon />}
          foot={`${packet.vendor} · ${active.met} met of ${active.overlapping_count} mapped`}
        >
          <p className="kpi-value" aria-live="polite" aria-atomic="true">
            <span className="mono">{active.coverage_pct}</span>
            <span className="kpi-unit">{active.short_name}</span>
          </p>
          <Meter ratio={active.coverage_tenths / 1000} tone={activeTone} />
        </Kpi>
        <Kpi label="Clean-Room Provenance" className="kpi-shield" icon={<CheckCircleIcon />} foot="Zero copied standard text">
          <div className="cw-provenance">
            <p className="kpi-value">
              <span className="mono">{FRAMEWORKS.length - POINTER_COUNT}</span>
              <span className="kpi-unit">open/conditional</span>
            </p>
            <p className="kpi-value">
              <span className="mono">{POINTER_COUNT}</span>
              <span className="kpi-unit">pointer-only</span>
            </p>
          </div>
        </Kpi>
      </div>

      <div className="pills cw-families" role="group" aria-label="Filter by framework family">
        {FAMILIES.map((name) => (
          <button key={name} type="button" className="pill cw-family-pill" aria-pressed={family === name} onClick={() => setFamily(name)}>
            {name === 'All' ? `All (${FRAMEWORKS.length})` : (
              <>
                <span>{name}</span>
                <span className="cw-family-n">{FAMILY_COUNTS.get(name)}</span>
              </>
            )}
          </button>
        ))}
      </div>

      <div className="cw-panes">
        <section className="card cw-directory" aria-labelledby="directory-h">
          <div className="cw-directory-head">
            <h4 className="card-title" id="directory-h">
              Frameworks
              <span className="cw-count-badge" aria-live="polite">{visible.length} of {FRAMEWORKS.length}</span>
            </h4>
            <label className="search-field">
              <SearchIcon />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                aria-label="Search frameworks"
                placeholder="Search by name, family, or ID"
                data-testid="framework-search"
              />
            </label>
          </div>
          <ul className="cw-list" data-testid="framework-list" key={family + query}>
            {visible.map((r) => {
              const tone = readinessTone(r.coverage_tenths / 10);
              return (
                <li key={r.framework_id}>
                  <button
                    type="button"
                    className="cw-item"
                    data-framework={r.framework_id}
                    aria-pressed={active.framework_id === r.framework_id}
                    aria-controls="framework-detail"
                    onClick={() => { setLocalId(r.framework_id); onSelectFramework?.(r.framework_id); }}
                  >
                    <span className="cw-item-top">
                      <span className="cw-item-name">{r.short_name}</span>
                      <span className={`mono cw-percent cw-pct-${tone}`}>{r.coverage_pct}</span>
                    </span>
                    <Meter ratio={r.coverage_tenths / 1000} tone={tone} />
                    <span className="cw-item-meta">
                      <span className="cw-tags">
                        <span className="tag cw-jurisdiction">{r.jurisdiction}</span>
                        <LicenceTag ring={r.licence_ring} />
                      </span>
                      <span className="cw-item-edges">{r.mapped_total} mapped</span>
                    </span>
                  </button>
                </li>
              );
            })}
            {visible.length === 0 && (
              <li className="cw-empty">
                No matching frameworks.
                <button type="button" className="link-btn" onClick={() => { setSearch(''); setFamily('All'); }}>Clear filters</button>
              </li>
            )}
          </ul>
        </section>
        <FrameworkDetail key={active.framework_id} active={active} vendor={packet.vendor} onAsk={onAskFramework} />
      </div>
      <CrosswalkComposer review={review} vendor={packet.vendor} />
    </section>
  );
}

function LicenceTag({ ring }: { ring: LicenceRing }) {
  const color = ring === 'open' ? 'tag-ok' : ring === 'pointers' ? 'tag-accent' : 'tag-warn';
  return <span className={`tag ${color}`}>{LICENCES[ring]}</span>;
}

function EditionAlert({ binding, code = 'R004' }: { binding: EditionBinding; code?: string }) {
  return (
    <div className="callout callout-warn cw-alert" role="status">
      <ShieldAlertIcon />
      <div>
        <strong className="mono">{code}</strong> · Edition pin effective <time>{binding.effective_date}</time>
        <p>{binding.note}</p>
      </div>
    </div>
  );
}

function RelationChip({ value }: { value: ComposedEdge['composed_relation'] }) {
  return (
    <span className={`tag cw-relation ${value === 'unknown' || value === 'no_relationship' ? 'cw-neutral' : 'tag-accent'}`}>
      {value} <span aria-hidden="true">{SYMBOLS[value]}</span>
    </span>
  );
}

function FrameworkDetail({ active, vendor, onAsk }: {
  active: FrameworkReadiness;
  vendor: string;
  onAsk?: Props['onAskFramework'];
}) {
  const [relation, setRelation] = useState<IR8477Relation | null>(null);
  const entry = FRAMEWORKS.find((f) => f.id === active.framework_id)!;
  const controls = active.mapped_controls?.filter((edge) => !relation || edge.relation === relation) ?? [];
  const tone = readinessTone(active.coverage_tenths / 10);

  return (
    <section className="card cw-detail" id="framework-detail" data-testid="framework-detail" aria-labelledby="framework-h">
      <div className="cw-info">
        <div className="cw-detail-head">
          <div className="cw-detail-identity">
            <div className="cw-tags cw-detail-badges">
              <span className="tag cw-jurisdiction">{entry.jurisdiction}</span>
              <LicenceTag ring={entry.licence_ring} />
              <span className="cw-edition-chip">Edition {entry.edition}</span>
              <span className="mono cw-id-pill">{entry.id}</span>
            </div>
            <h4 id="framework-h" className="cw-detail-title">{entry.short_name}</h4>
            <p className="cw-detail-sub">{entry.title}</p>
          </div>
          <div className="cw-links cw-detail-actions">
            <a className="link-btn" href={entry.source_url} target="_blank" rel="noreferrer">
              Publisher source <JumpIcon /><span className="visually-hidden"> (opens in a new tab)</span>
            </a>
            {onAsk && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onAsk(entry.id)}>
                <BookIcon /> Ask Policy Q&amp;A
              </button>
            )}
          </div>
        </div>

        <p className="cw-licence-note">{entry.licence_note}</p>
        {active.binding_alerts.map((binding) => <EditionAlert key={binding.binding_id} binding={binding} />)}

        <div className="cw-readiness">
          <div className="cw-readiness-top">
            <p className="cw-readiness-score">
              <strong className="mono">{active.coverage_pct}</strong>
              <span>coverage for {vendor}</span>
            </p>
            <p className="cw-readiness-counts">
              <span className="cw-stat-ok">{active.met} met</span>
              <span aria-hidden="true"> · </span>
              <span className="cw-stat-warn">{active.partial} partial</span>
              <span aria-hidden="true"> · </span>
              <span className="cw-stat-danger">{active.not_met} not met</span>
              <span aria-hidden="true"> · </span>
              <span>{active.insufficient} insufficient</span>
            </p>
          </div>
          <Meter ratio={active.coverage_tenths / 1000} tone={tone} />
          <p className="cw-readiness-foot">
            Coverage uses {active.overlapping_count} overlapping mappings. Partial earns half credit.
            {active.zero_reuse_count > 0 && ` Excludes ${active.zero_reuse_count} mappings with zero reuse.`}
          </p>
        </div>

        <div className="cw-heading cw-studio-head">
          <h5>NIST IR 8477 set-relationship studio</h5>
          <span className="cw-count-badge" aria-live="polite">{controls.length} of {active.mapped_total} mappings</span>
        </div>
        <div className="pills cw-relations" role="group" aria-label="Filter mappings by relationship">
          {IR8477_RELATIONS.map((value) => (
            <button
              key={value}
              type="button"
              className="pill cw-relation"
              aria-pressed={relation === value}
              disabled={!active.relation_counts[value]}
              onClick={() => setRelation(relation === value ? null : value)}
            >
              {value} <span aria-hidden="true">{SYMBOLS[value]}</span>
              <b>{active.relation_counts[value]}</b>
            </button>
          ))}
        </div>
        <p className="cw-scroll-hint">Scroll across for controls and vendor status.</p>
      </div>

      <div className="table-wrap" tabIndex={0} role="region" aria-label={`${entry.short_name} mapped controls`} key={relation}>
        <table className="data-table cw-controls-table">
          <thead>
            <tr>
              <th scope="col">VA question</th>
              <th scope="col">Relationship</th>
              <th scope="col">Control</th>
              <th scope="col">VA status</th>
            </tr>
          </thead>
          <tbody>
            {controls.map((edge) => (
              <tr key={edge.edge_id}>
                <td className="mono">{edge.question_id}</td>
                <td><RelationChip value={edge.relation} /></td>
                <td>
                  <span className="mono cw-control-ref">{edge.control_ref}</span>
                  <span className="cw-control-title">{edge.control_title}</span>
                </td>
                <td><span className={`status-chip st-${edge.status}`}>{STATUS_LABEL[edge.status]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function FrameworkSelect({ label, value, onChange }: { label: string; value: string; onChange: (id: string) => void }) {
  return (
    <label className="select-field">
      <span className="field-label">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {FRAMEWORKS.map((entry) => <option key={entry.id} value={entry.id}>{entry.short_name}</option>)}
      </select>
    </label>
  );
}

function CrosswalkComposer({ review, vendor }: { review: Review; vendor: string }) {
  const [source, setSource] = useState('aicpa-soc2@2017');
  const [target, setTarget] = useState('eu-reg:2022-2554');
  const [cmmc, setCmmc] = useState(false);
  const result = useMemo(() => composeCrosswalk(
    FRAMEWORKS_CROSSWALK, source, target, review, cmmc ? { program: 'cmmc' } : null,
  ), [source, target, review, cmmc]);
  const shared = result.shared_question_ids.length;

  return (
    <section className="card cw-composer" data-testid="ir8477-composer" id="ir8477-composer" aria-labelledby="composer-h">
      <div className="cw-info">
        <div className="cw-heading">
          <div>
            <h4 className="card-title" id="composer-h"><FlowIcon /> NIST IR 8477 Crosswalk Composer</h4>
            <p className="cw-composer-sub">Trace controls through a shared VA question. CMMC scope checks edition requirements for both frameworks.</p>
          </div>
        </div>
        <div className="cw-selects">
          <FrameworkSelect label="Source Framework" value={source} onChange={setSource} />
          <FrameworkSelect label="Target Framework" value={target} onChange={setTarget} />
          <label className="cw-scope">
            <input type="checkbox" checked={cmmc} onChange={(e) => setCmmc(e.target.checked)} />
            <span aria-hidden="true">{cmmc && <CheckIcon />}</span>
            CMMC Scope
          </label>
        </div>
        {result.warnings.map((warning) => <EditionAlert key={warning.binding_id} binding={warning} code={warning.code} />)}
        <p className="cw-composer-summary" aria-live="polite">
          {shared === 0 ? 'No shared VA questions. Choose another framework to compare.' : (
            <><strong>{result.pairs.length} control {result.pairs.length === 1 ? 'pair' : 'pairs'}</strong> · {shared} shared {shared === 1 ? 'question' : 'questions'} · Live status for {vendor}</>
          )}
        </p>
        {result.pairs.some((pair) => pair.composed_relation === 'unknown') && (
          <p className="cw-composer-note">Unknown means the two mappings do not establish a relationship between the controls.</p>
        )}
        {shared > 0 && <p className="cw-scroll-hint">Scroll across for target controls and composed relations.</p>}
      </div>
      {shared > 0 && (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Composed IR 8477 relationships" key={`${source}/${target}`}>
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Source control</th>
                <th scope="col">Source to VA</th>
                <th scope="col">VA question</th>
                <th scope="col">VA to target</th>
                <th scope="col">Target control</th>
                <th scope="col">Composed relation</th>
                <th scope="col">VA status</th>
              </tr>
            </thead>
            <tbody>
              {result.pairs.map((pair) => (
                <tr key={`${pair.question_id}/${pair.source_control}/${pair.target_control}`}>
                  <td className="mono">{pair.source_control}</td>
                  <td><RelationChip value={pair.source_to_pivot} /></td>
                  <td className="mono">{pair.question_id}</td>
                  <td><RelationChip value={pair.pivot_to_target} /></td>
                  <td className="mono">{pair.target_control}</td>
                  <td><RelationChip value={pair.composed_relation} /></td>
                  <td>{pair.status ? <span className={`status-chip st-${pair.status}`}>{STATUS_LABEL[pair.status]}</span> : 'Unreviewed'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
