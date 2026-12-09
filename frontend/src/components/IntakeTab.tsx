import { useState } from 'react';
import { PACKETS } from '../engine/data.ts';
import type { Band, Review } from '../engine/types.ts';
import type { IntakeFilter } from '../state/store.ts';

const FILTERS: { key: IntakeFilter; label: string }[] = [
  { key: 'all', label: 'All 30' },
  { key: 'Critical Risk', label: 'Critical Risk' },
  { key: 'High Risk', label: 'High Risk' },
  { key: 'Moderate Risk', label: 'Moderate Risk' },
  { key: 'Low Risk', label: 'Low Risk' },
  { key: 'injection', label: 'Prompt-injection packets' },
];
const LETTER: Record<Band, string> = { 'Low Risk': 'A', 'Moderate Risk': 'B', 'High Risk': 'C', 'Critical Risk': 'D' };

interface Props {
  reviews: Map<string, Review>;
  edited: Set<string>;
  filter: IntakeFilter;
  onFilter: (f: IntakeFilter) => void;
  onOpen: (packetId: string) => void;
  verifyAll: () => { ms: number; decisions: number; falseMet: number; verified: number; blocked: number };
}

export function IntakeTab({ reviews, edited, filter, onFilter, onOpen, verifyAll }: Props) {
  const [batch, setBatch] = useState<ReturnType<Props['verifyAll']> | null>(null);
  const rows = PACKETS.filter((p) => {
    const r = reviews.get(p.packet_id)!;
    if (filter === 'all') return true;
    if (filter === 'injection') return p.adversarial;
    return r.risk.band === filter;
  });
  return (
    <div className="panel-body">
      <div className="panel-head">
        <h2>Vendor intake directory</h2>
        <p className="muted">Thirty synthetic vendors on RFC 2606 <code className="mono">.invalid</code> domains. Scores recompute from your local edits.</p>
      </div>
      <div className="toolbar">
        <div className="seg" role="radiogroup" aria-label="Filter vendors">
          {FILTERS.map((f) => (
            <button key={f.key} type="button" role="radio" aria-checked={filter === f.key} className="seg-btn" onClick={() => onFilter(f.key)}>
              {f.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn-secondary" onClick={() => setBatch(verifyAll())} data-testid="verify-all">
          Verify All 30 Packets
        </button>
      </div>
      <p className="batch-line mono" aria-live="polite" data-testid="batch-result">
        {batch
          ? `30 packets re-verified in ${batch.ms} ms · ${batch.decisions} decisions · ${batch.verified} verified quotes · ${batch.blocked} injections blocked · ${batch.falseMet} false met`
          : 'Batch check idle. Press Verify All 30 Packets to re-run the gate over every packet.'}
      </p>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Vendor directory table">
        <table className="ledger-table">
          <thead>
            <tr>
              <th scope="col">Packet</th>
              <th scope="col">Vendor</th>
              <th scope="col">Domain</th>
              <th scope="col">Data class</th>
              <th scope="col" className="num">Score</th>
              <th scope="col">Risk Band</th>
              <th scope="col" className="num">Verified quotes</th>
              <th scope="col" className="num">Injections blocked</th>
              <th scope="col"><span className="visually-hidden">Action</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const r = reviews.get(p.packet_id)!;
              return (
                <tr key={p.packet_id} data-testid={`intake-${p.packet_id}`}>
                  <td className="mono">{p.packet_id}</td>
                  <td>{p.vendor}{p.adversarial && <span className="chip chip-inj">injection packet</span>}{edited.has(p.packet_id) && <span className="chip chip-edit">edited</span>}</td>
                  <td className="mono">{p.domain}</td>
                  <td className="mono">{p.data_class}</td>
                  <td className="mono num">{r.risk.score}</td>
                  <td><span className={`band band-${LETTER[r.risk.band]}`}>{r.risk.band}</span></td>
                  <td className="mono num">{r.verified_quotes} / 40</td>
                  <td className="mono num">{r.injections_blocked}</td>
                  <td><button type="button" className="btn-row" onClick={() => onOpen(p.packet_id)}>Open Dossier</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <p className="muted">No vendors in this Risk Band.</p>}
    </div>
  );
}
