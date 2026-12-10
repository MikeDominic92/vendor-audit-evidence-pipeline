import { useMemo, useState } from 'react';
import { PACKETS } from '../engine/data.ts';
import type { Band, Review } from '../engine/types.ts';
import type { IntakeFilter } from '../state/store.ts';
import { ArrowRightIcon, PortfolioIcon, ShieldIcon, TimerIcon } from './Icons.tsx';
import { classPill } from './TopBar.tsx';
import { BAND_ORDER, BAND_SHORT, BAND_TONE, BandChip, Kpi, Meter, StackedBar } from './Viz.tsx';

const FILTERS: { key: IntakeFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'Critical Risk', label: 'Critical' },
  { key: 'High Risk', label: 'High' },
  { key: 'Moderate Risk', label: 'Moderate' },
  { key: 'Low Risk', label: 'Low' },
  { key: 'injection', label: 'With Injections' },
];

export interface BatchResult { ms: number; decisions: number; falseMet: number; verified: number; blocked: number }

interface Props {
  reviews: Map<string, Review>;
  edited: Set<string>;
  filter: IntakeFilter;
  onFilter: (f: IntakeFilter) => void;
  onOpen: (packetId: string) => void;
  verifyAll: () => BatchResult;
}

export function IntakeTab({ reviews, edited, filter, onFilter, onOpen, verifyAll }: Props) {
  const [batch, setBatch] = useState<BatchResult | null>(null);

  const stats = useMemo(() => {
    const counts: Record<Band, number> = { 'Critical Risk': 0, 'High Risk': 0, 'Moderate Risk': 0, 'Low Risk': 0 };
    let tenths = 0, verified = 0, blocked = 0, withInj = 0;
    for (const p of PACKETS) {
      const r = reviews.get(p.packet_id)!;
      counts[r.risk.band]++;
      tenths += r.risk.score_tenths;
      verified += r.verified_quotes;
      blocked += r.injections_blocked;
      if (r.injections_blocked > 0) withInj++;
    }
    return { counts, avg: (tenths / PACKETS.length / 10).toFixed(1), verified, blocked, withInj };
  }, [reviews]);

  const rows = PACKETS.filter((p) => {
    const r = reviews.get(p.packet_id)!;
    if (filter === 'all') return true;
    if (filter === 'injection') return p.adversarial;
    return r.risk.band === filter;
  });
  const total = PACKETS.length;
  const maxBand = Math.max(...Object.values(stats.counts));

  return (
    <div className="tab-page">
      <div className="page-head">
        <div className="page-title">
          <p className="eyebrow">Vendor Portfolio</p>
          <h2>Third-party risk portfolio</h2>
          <p className="page-sub">Thirty synthetic vendors on RFC 2606 <code className="mono">.invalid</code> domains. Every score recomputes from your local edits.</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn btn-primary" onClick={() => setBatch(verifyAll())} data-testid="verify-all">
            <TimerIcon /> Verify All {total} Packets (Live Benchmark)
          </button>
        </div>
      </div>

      <p className={`bench-line${batch ? ' is-done' : ''}`} aria-live="polite" data-testid="batch-result">
        {batch
          ? <><strong className="mono">{batch.ms} ms</strong> · {total} packets re-verified · {batch.decisions} decisions · {batch.verified} verified quotes · {batch.blocked} injections blocked · {batch.falseMet} false met</>
          : <>Benchmark idle. Re-runs the verbatim quote gate and scorer over all {total} packets in this browser.</>}
      </p>

      <div className="kpi-grid">
        <Kpi label="Vendors monitored" icon={<PortfolioIcon />} foot={<>{stats.withInj} packets carried prompt-injection attempts</>}>
          <p className="kpi-value"><span className="mono">{total}</span><span className="kpi-unit">active packets</span></p>
        </Kpi>
        <Kpi label="Average risk score" foot={<>Mean of deterministic scores, 0 to 100 (higher is safer)</>}>
          <p className="kpi-value"><span className="mono">{stats.avg}</span><span className="kpi-unit">/ 100</span></p>
          <Meter ratio={Number(stats.avg) / 100} tone="accent" />
        </Kpi>
        <Kpi label="Critical + High exposure" foot={<>{stats.counts['Critical Risk']} Critical · {stats.counts['High Risk']} High</>}>
          <p className="kpi-value"><span className="mono">{stats.counts['Critical Risk'] + stats.counts['High Risk']}</span><span className="kpi-unit">of {total} vendors</span></p>
          <Meter ratio={(stats.counts['Critical Risk'] + stats.counts['High Risk']) / total} tone="critical" />
        </Kpi>
        <Kpi label="Injections blocked" icon={<ShieldIcon />} foot={<>{stats.verified.toLocaleString('en-US')} verified quotes across {total * 40} questions</>}>
          <p className="kpi-value"><span className="mono">{stats.blocked}</span><span className="kpi-unit">injected claims rejected</span></p>
        </Kpi>
      </div>

      <section className="card dist-card" aria-labelledby="dist-h">
        <div className="card-head">
          <div>
            <h3 id="dist-h" className="card-title">Risk Band distribution</h3>
            <p className="card-sub">Select a band to filter the vendor table</p>
          </div>
        </div>
        <StackedBar
          label={BAND_ORDER.map((b) => `${stats.counts[b]} ${b}`).join(', ')}
          segments={BAND_ORDER.map((b) => ({ key: b, label: BAND_SHORT[b], value: stats.counts[b], tone: BAND_TONE[b] }))}
          legend={false}
        />
        <div className="band-rows">
          {BAND_ORDER.map((b) => (
            <button key={b} type="button" className="band-row" aria-pressed={filter === b} onClick={() => onFilter(filter === b ? 'all' : b)}>
              <span className={`legend-key fill-${BAND_TONE[b]}`} aria-hidden="true" />
              <span className="band-row-name">{b}</span>
              <Meter ratio={maxBand ? stats.counts[b] / maxBand : 0} tone={BAND_TONE[b]} />
              <span className="mono band-row-n">{stats.counts[b]}</span>
              <span className="band-row-pct">{Math.round((stats.counts[b] / total) * 100)}%</span>
            </button>
          ))}
        </div>
      </section>

      <section className="card table-card" aria-labelledby="vendors-table-h">
        <div className="card-head">
          <div>
            <h3 id="vendors-table-h" className="card-title">Vendors</h3>
            <p className="card-sub">{rows.length} of {total} shown</p>
          </div>
          <div className="pills" role="radiogroup" aria-label="Filter vendors">
            {FILTERS.map((f) => (
              <button key={f.key} type="button" role="radio" aria-checked={filter === f.key} className="pill" onClick={() => onFilter(f.key)}>
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Vendor portfolio table">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Vendor</th>
                <th scope="col" className="col-service">Service</th>
                <th scope="col">Data class</th>
                <th scope="col">Risk score</th>
                <th scope="col">Risk Band</th>
                <th scope="col" className="num">Verified</th>
                <th scope="col" className="num">Blocked</th>
                <th scope="col"><span className="visually-hidden">Action</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const r = reviews.get(p.packet_id)!;
                return (
                  <tr key={p.packet_id} data-testid={`intake-${p.packet_id}`}>
                    <td>
                      <span className="cell-vendor">
                        <span className="cell-name">{p.vendor}</span>
                        <span className="cell-sub"><span className="mono">{p.packet_id}</span> · <span className="mono">{p.domain}</span></span>
                      </span>
                      {edited.has(p.packet_id) && <span className="tag tag-accent">edited</span>}
                    </td>
                    <td className="cell-service col-service">{p.service}</td>
                    <td><span className="class-pill">{classPill(p.data_class).split(' · ')[0]}</span></td>
                    <td>
                      <span className="score-cell">
                        <Meter ratio={r.risk.score_tenths / 1000} tone={BAND_TONE[r.risk.band]} />
                        <span className="mono">{r.risk.score}</span>
                      </span>
                    </td>
                    <td><BandChip band={r.risk.band} /></td>
                    <td className="mono num">{r.verified_quotes}/40</td>
                    <td className="num">
                      {r.injections_blocked > 0
                        ? <span className="inj-badge"><ShieldIcon /><span className="mono">{r.injections_blocked}</span><span className="visually-hidden"> injections blocked</span></span>
                        : <span className="mono muted-num">0</span>}
                    </td>
                    <td>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => onOpen(p.packet_id)} aria-label={`Open Workbench for ${p.vendor}`}>
                        Open Workbench <ArrowRightIcon />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <p className="empty">No vendors in this Risk Band.</p>}
      </section>
    </div>
  );
}
