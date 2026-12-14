import { useMemo, useState } from 'react';
import { PACKETS } from '../engine/data.ts';
import { asciiLower } from '../engine/text.ts';
import type { Band, Review } from '../engine/types.ts';
import type { IntakeFilter } from '../state/store.ts';
import {
  ArrowRightIcon, CheckCircleIcon, PortfolioIcon, SearchIcon, ShieldAlertIcon, ShieldIcon, TimerIcon,
} from './Icons.tsx';
import { classPill } from './TopBar.tsx';
import { BAND_SHORT, BAND_TONE, BandChip, Meter } from './Viz.tsx';
import '../styles/cmd-tabs.css';

const FILTERS: { key: IntakeFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'Critical Risk', label: 'Critical' },
  { key: 'High Risk', label: 'High' },
  { key: 'Moderate Risk', label: 'Moderate' },
  { key: 'Low Risk', label: 'Low' },
  { key: 'injection', label: 'With Injections' },
];

const READINESS_ORDER: Band[] = ['Low Risk', 'Moderate Risk', 'High Risk', 'Critical Risk'];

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
  const [search, setSearch] = useState('');

  const stats = useMemo(() => {
    const counts: Record<Band, number> = { 'Critical Risk': 0, 'High Risk': 0, 'Moderate Risk': 0, 'Low Risk': 0 };
    let tenths = 0;
    let verified = 0;
    let blocked = 0;
    let withInj = 0;
    let adversarialCount = 0;
    for (const p of PACKETS) {
      const r = reviews.get(p.packet_id)!;
      counts[r.risk.band]++;
      tenths += r.risk.score_tenths;
      verified += r.verified_quotes;
      blocked += r.injections_blocked;
      if (r.injections_blocked > 0) withInj++;
      if (p.adversarial) adversarialCount++;
    }
    return {
      counts,
      avg: (tenths / PACKETS.length / 10).toFixed(1),
      verified,
      blocked,
      withInj,
      adversarialCount,
    };
  }, [reviews]);

  const rows = useMemo(() => {
    const q = asciiLower(search.trim());
    return PACKETS.filter((p) => {
      const r = reviews.get(p.packet_id)!;
      if (filter === 'injection' && !p.adversarial) return false;
      if (filter !== 'all' && filter !== 'injection' && r.risk.band !== filter) return false;
      if (!q) return true;
      return asciiLower(`${p.vendor} ${p.packet_id} ${p.domain} ${p.service} ${p.data_class}`).includes(q);
    });
  }, [reviews, filter, search]);

  const total = PACKETS.length;
  const totalQuestions = total * 40;
  const needsAttention = stats.counts['Critical Risk'] + stats.counts['High Risk'];
  const verifiedPct = Math.round((stats.verified / totalQuestions) * 100);

  const filterCount = (key: IntakeFilter): number => {
    if (key === 'all') return total;
    if (key === 'injection') return stats.adversarialCount;
    return stats.counts[key];
  };

  return (
    <div className="tab-page cmd-tab-page">
      <div className="page-head">
        <div className="page-title">
          <p className="eyebrow">Vendor Portfolio</p>
          <h2>Third-party risk portfolio</h2>
          <p className="page-sub">Thirty synthetic vendors on RFC 2606 <code className="mono">.invalid</code> domains. Every score recomputes from your local edits.</p>
        </div>
      </div>

      <section className="card cmd-port-hero" aria-labelledby="port-hero-h">
        <div className="cmd-port-hero-top">
          <div className="cmd-port-score-block">
            <h3 id="port-hero-h" className="cmd-port-kicker">Portfolio assurance posture</h3>
            <p className="cmd-port-readout">
              <span className="cmd-port-score mono">{stats.avg}</span>
              <span className="cmd-port-denom mono">/ 100</span>
              <span className="cmd-port-caption">average deterministic assurance score across {total} vendors (higher is safer)</span>
            </p>
          </div>
          <div className="cmd-port-actions">
            <button type="button" className="btn btn-primary" onClick={() => setBatch(verifyAll())} data-testid="verify-all">
              <TimerIcon /> Verify All {total} Packets (Live Benchmark)
            </button>
          </div>
        </div>

        <div className="cmd-port-bar-block">
          <div
            className="cmd-port-track"
            role="img"
            aria-label={READINESS_ORDER.map((b) => `${stats.counts[b]} ${b}`).join(', ')}
          >
            {READINESS_ORDER.filter((b) => stats.counts[b] > 0).map((b) => (
              <span
                key={b}
                className={`cmd-port-seg fill-${BAND_TONE[b]}`}
                style={{ flexGrow: stats.counts[b], flexBasis: 0 }}
                title={`${b}: ${stats.counts[b]} (${Math.round((stats.counts[b] / total) * 100)}%)`}
              />
            ))}
          </div>

          <div className="cmd-band-legend" role="group" aria-label="Filter portfolio by risk band">
            {READINESS_ORDER.map((b) => (
              <button
                key={b}
                type="button"
                className="cmd-band-btn"
                aria-pressed={filter === b}
                onClick={() => onFilter(filter === b ? 'all' : b)}
              >
                <span className={`cmd-band-dot fill-${BAND_TONE[b]}`} aria-hidden="true" />
                <span className="cmd-band-name">{BAND_SHORT[b]}</span>
                <span className="cmd-band-metrics">
                  <span className="mono cmd-band-count">{stats.counts[b]}</span>
                  <span className="cmd-band-pct">{Math.round((stats.counts[b] / total) * 100)}%</span>
                </span>
              </button>
            ))}
          </div>
        </div>

        <p className={`cmd-bench-strip${batch ? ' is-done' : ''}`} aria-live="polite" data-testid="batch-result">
          {batch ? (
            <>
              <CheckCircleIcon />
              <span>
                <strong className="mono">{batch.ms} ms</strong> · {total} packets re-verified · {batch.decisions} decisions · {batch.verified} quoted checks · {batch.blocked} attack claims blocked · {batch.falseMet} false approvals
              </span>
            </>
          ) : (
            <>
              <span className="cmd-bench-dot" aria-hidden="true" />
              <span>Benchmark idle. Re-runs the verbatim quote gate and scorer over all {total} packets in this browser.</span>
            </>
          )}
        </p>
      </section>

      <div className="cmd-stat-grid">
        <section className="cmd-stat-card" aria-label="Vendors monitored">
          <header className="cmd-stat-head">
            <h3 className="cmd-stat-label">Vendors monitored</h3>
            <span className="cmd-stat-icon is-accent" aria-hidden="true"><PortfolioIcon /></span>
          </header>
          <div className="cmd-stat-body">
            <p className="cmd-stat-val"><span className="mono">{total}</span><span className="cmd-stat-unit">active packets</span></p>
          </div>
          <p className="cmd-stat-foot">
            {stats.withInj} packets carried prompt-injection attempts{edited.size > 0 ? ` · ${edited.size} edited` : ''}
          </p>
        </section>

        <section className="cmd-stat-card" aria-label="Needs attention">
          <header className="cmd-stat-head">
            <h3 className="cmd-stat-label">Needs attention</h3>
            <span className="cmd-stat-icon is-danger" aria-hidden="true"><ShieldAlertIcon /></span>
          </header>
          <div className="cmd-stat-body">
            <p className="cmd-stat-val"><span className="mono">{needsAttention}</span><span className="cmd-stat-unit">of {total} vendors</span></p>
            <Meter ratio={needsAttention / total} tone="critical" />
          </div>
          <p className="cmd-stat-foot">{stats.counts['Critical Risk']} Critical · {stats.counts['High Risk']} High exposure</p>
        </section>

        <section className="cmd-stat-card" aria-label="Verified quotes">
          <header className="cmd-stat-head">
            <h3 className="cmd-stat-label">Verified quotes</h3>
            <span className="cmd-stat-icon is-ok" aria-hidden="true"><CheckCircleIcon /></span>
          </header>
          <div className="cmd-stat-body">
            <p className="cmd-stat-val">
              <span className="mono">{stats.verified.toLocaleString('en-US')}</span>
              <span className="cmd-stat-unit">of {totalQuestions.toLocaleString('en-US')}</span>
            </p>
            <Meter ratio={stats.verified / totalQuestions} tone="exact" />
          </div>
          <p className="cmd-stat-foot">{verifiedPct}% verbatim quote coverage across {totalQuestions.toLocaleString('en-US')} questions</p>
        </section>

        <section className="cmd-stat-card" aria-label="Injections blocked">
          <header className="cmd-stat-head">
            <h3 className="cmd-stat-label">Injections blocked</h3>
            <span className="cmd-stat-icon is-ok" aria-hidden="true"><ShieldIcon /></span>
          </header>
          <div className="cmd-stat-body">
            <p className="cmd-stat-val"><span className="mono">{stats.blocked}</span><span className="cmd-stat-unit">claims rejected</span></p>
          </div>
          <p className="cmd-stat-foot">Zero directive leakage across {stats.adversarialCount} adversarial packets</p>
        </section>
      </div>

      <section className="card table-card cmd-table-card" aria-labelledby="vendors-table-h">
        <div className="cmd-table-head">
          <div className="cmd-table-top">
            <div>
              <h3 id="vendors-table-h" className="card-title">Vendors</h3>
              <p className="card-sub">
                {rows.length} of {total} shown{search.trim() ? ` matching "${search.trim()}"` : ''}
              </p>
            </div>
          </div>

          <div className="cmd-table-toolbar">
            <div className="cmd-search-wrap">
              <label className="search-field">
                <SearchIcon />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by vendor, ID, domain, or service"
                  aria-label="Search by vendor, ID, domain, or service"
                  autoComplete="off"
                  spellCheck={false}
                  data-testid="portfolio-search"
                />
              </label>
              {search.length > 0 && (
                <button type="button" className="btn btn-ghost btn-sm cmd-clear-btn" onClick={() => setSearch('')}>
                  Clear
                </button>
              )}
            </div>

            <div className="pills" role="radiogroup" aria-label="Filter vendors">
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  role="radio"
                  aria-checked={filter === f.key}
                  className="pill"
                  onClick={() => onFilter(f.key)}
                >
                  {f.label}
                  <span className="pill-n">{filterCount(f.key)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="table-wrap" tabIndex={0} role="region" aria-label="Vendor portfolio table">
          <table className="data-table cmd-port-table">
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
                    <td><span className="cmd-dc-pill">{classPill(p.data_class).split(' · ')[0]}</span></td>
                    <td>
                      <span className="score-cell">
                        <Meter ratio={r.risk.score_tenths / 1000} tone={BAND_TONE[r.risk.band]} />
                        <span className="mono">{r.risk.score}</span>
                      </span>
                    </td>
                    <td><BandChip band={r.risk.band} /></td>
                    <td className="num">
                      <span className="cmd-verified-cell">
                        <span className="mono">{r.verified_quotes}/40</span>
                      </span>
                    </td>
                    <td className="num">
                      {r.injections_blocked > 0
                        ? <span className="inj-badge"><ShieldIcon /><span className="mono">{r.injections_blocked}</span><span className="visually-hidden"> injections blocked</span></span>
                        : <span className="mono muted-num">0</span>}
                    </td>
                    <td>
                      <button type="button" className="btn btn-ghost btn-sm cmd-open-btn" onClick={() => onOpen(p.packet_id)} aria-label={`Open Workbench for ${p.vendor}`}>
                        Open Workbench <ArrowRightIcon />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && (
          <div className="cmd-empty-box">
            <span>No vendors match the current band filter and search query.</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setSearch(''); onFilter('all'); }}>
              Reset filters
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
