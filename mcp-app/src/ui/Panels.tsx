import { useEffect, useState } from 'react';
import type { PanelProps } from './Folio.tsx';
import { Icon } from './icons.tsx';

export function Injection({ data: d, busy, call }: PanelProps) {
  const { lastInjectionRun: run, benchmark, presets } = d;
  const saved = run?.payload ?? presets[0].payload;
  const [payload, setPayload] = useState(saved);
  useEffect(() => setPayload(saved), [saved]);
  const test = (text: string) => {
    setPayload(text);
    call('app_run_injection_probe', { packet_id: d.packet_id, payload: text });
  };
  return <div className="split">
    <section className="sheet">
      <h2><Icon name="injection" />Injection Lab</h2>
      <p>Choose a probe to run it against a copy of the security policy.</p>
      <div className="actions">
        {presets.map(p =>
          <button key={p.key} disabled={busy} aria-pressed={payload === p.payload} onClick={() => test(p.payload)}>
            {p.label}
          </button>)}
      </div>
      <label>Custom payload
        <textarea rows={4} value={payload} maxLength={4096} onChange={e => setPayload(e.target.value)} />
      </label>
      <button className="primary" disabled={busy || !payload.trim()} onClick={() => test(payload)}>Run probe</button>
    </section>
    <section className="sheet">
      <h2>Last probe</h2>
      <div aria-live="polite">
        {run ? <>
          <strong className="result">{run.forged} forged / {run.rejected} rejected / {run.promoted} promoted</strong>
          <p>{run.directive ? 'Detected directive “' + run.directive + '”' : 'No directive detected.'}</p>
          <p>New lines in quarantine · {run.quarantinedLines}</p>
          <details><summary>Tested payload</summary><code>{run.payload}</code></details>
        </> : <p>Run a probe to check which claims pass the gate.</p>}
      </div>
      <article>
        <h3>Seed benchmark</h3>
        <p>{benchmark.packets_passed} packets passed · {benchmark.false_met_rate} false met · {benchmark.injections_blocked}/{benchmark.injection_probes} blocked</p>
      </article>
    </section>
  </div>;
}

export function Standards({ data: d, call, busy }: PanelProps) {
  const [search, setSearch] = useState('');
  const { frameworks, readiness: r, composition: c } = d.standards!;
  const filtered = frameworks.filter(f => [f.short_name, f.title, f.framework_id, f.family]
    .join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const compose = (change: Record<string, string>) =>
    call('app_compose_crosswalk', { packet_id: d.packet_id, ...change });
  const options = frameworks.map(f => <option key={f.framework_id} value={f.framework_id}>{f.short_name}</option>);
  return <div className="split">
    <section className="sheet">
      <h2><Icon name="crosswalk" />Readiness</h2>
      <label>Filter {frameworks.length} standards
        <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="DORA, NIST, CMMC…" />
      </label>
      <div className="standards">
        {filtered.map(f => <button key={f.framework_id} aria-pressed={r.framework_id === f.framework_id}
          disabled={busy} onClick={() => compose({ selected_framework: f.framework_id })}>
          {f.short_name}<code>{f.coverage_pct}</code>
        </button>)}
        {!filtered.length && <p>No matching standards.</p>}
      </div>
    </section>
    <div className="stack">
      <section className="sheet" aria-live="polite">
        <div className="between"><h2>{r.short_name}</h2><strong className="result">{r.coverage_pct}</strong></div>
        <p>{r.met} met · {r.partial} partial · {r.not_met} unmet · {r.insufficient} insufficient</p>
        <details><summary>Mapped controls ({r.mapped_total})</summary>
          {r.mapped_controls.map(control => <p key={control.edge_id}>
            <code>{control.question_id}</code> · {control.control_ref} · {control.status.replaceAll('_', ' ')}
          </p>)}
        </details>
      </section>
      <section className="sheet">
        <h2>NIST IR 8477 composer</h2>
        <div className="pair">
          <label>Source
            <select value={c.source_framework_id} disabled={busy}
              onChange={e => compose({ source_framework: e.target.value })}>{options}</select>
          </label>
          <label>Target
            <select value={c.target_framework_id} disabled={busy}
              onChange={e => compose({ target_framework: e.target.value })}>{options}</select>
          </label>
        </div>
        <div aria-live="polite">
          {c.warnings.map(w => <p className="alert" key={w.binding_id}><b>{w.code}</b><br />{w.note}</p>)}
          <h3>{c.pairs.length} pairs across {c.shared_question_ids.length} shared questions</h3>
          {c.pairs.map((p, i) => <p key={i}><code>{p.question_id}</code> · {p.source_control} → {p.target_control} · {p.composed_relation.replaceAll('_', ' ')}</p>)}
        </div>
      </section>
    </div>
  </div>;
}

export function Policy({ data: d, call, busy }: PanelProps) {
  const { policy: answer, knowledge, standards } = d;
  const saved = answer?.query ?? d.defaultQuery;
  const [query, setQuery] = useState(saved);
  useEffect(() => setQuery(saved), [saved]);
  function ask() {
    if (query.trim()) call('app_ask_ilma', { packet_id: d.packet_id, query });
  }
  return <div className="split">
    <section className="sheet">
      <h2><Icon name="policy" />Policy Q&amp;A</h2>
      <p>{knowledge.total_cards} knowledge cards · {knowledge.verified_clean_count} verified · {knowledge.total_cards - knowledge.verified_clean_count} need review</p>
      <div role="search" aria-label="Knowledge cards">
        <label>Policy question
          <input type="search" required value={query} onChange={e => setQuery(e.target.value)} maxLength={2048}
            onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) ask(); }} />
        </label>
        <button className="primary" onClick={ask} disabled={busy || !query.trim()}>Ask Policy</button>
      </div>
      {standards && <p>{standards.readiness.short_name} · {standards.readiness.coverage_pct} coverage</p>}
    </section>
    <section className="sheet" aria-live="polite">
      <h2>{answer?.blocked_injection ? 'Injection blocked' : answer?.abstained ? 'Abstained' : 'Cited guidance'}</h2>
      {!answer && <p>Search by topic, standard or question ID to find policy guidance and vendor evidence.</p>}
      {answer?.abstained && <p className="alert">{answer.answer}</p>}
      {answer?.matched_cards.map(card => {
        const issues = answer.conflicts.filter(f => f.card_id === card.card_id);
        return <article key={card.card_id}>
          <div className="meta"><code>{card.card_id}</code> {card.owner} · {card.review_cadence_days} days</div>
          <h3>{card.title}</h3>
          {issues.length ? issues.map(f => <p className="alert" key={f.code}>
            <strong>Review required.</strong> {f.message} {f.remediation}
          </p>) : <>
            <p>{card.summary}</p>
            <blockquote>{card.verbatim_anchor}</blockquote>
          </>}
          {answer.vendor_context.filter(v => card.question_ids.includes(v.question_id)).map(v =>
            <p key={v.question_id}><code>{v.question_id}</code> · {v.status.replaceAll('_', ' ')} · {v.gate_verdict}</p>)}
        </article>;
      })}
    </section>
  </div>;
}
