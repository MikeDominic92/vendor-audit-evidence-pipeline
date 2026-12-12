import type { Workspace } from '../state.ts';
import { Icon } from './icons.tsx';
import { Workbench } from './Workbench.tsx';
import { Injection, Standards, Policy } from './Panels.tsx';

const sections = {
  workbench: 'Workbench', injection: 'Injection Lab', crosswalk: '35 Standards', policy: 'Policy Q&A',
};
const tabs = Object.keys(sections) as (keyof typeof sections)[];

export type PanelProps = {
  data: Workspace;
  busy: boolean;
  call: (name: string, args: Record<string, unknown>) => void;
};
type Props = PanelProps & { notice: string; error: string; attach?: () => void; send?: () => void };

function Overview({ data: d, busy, call }: PanelProps) {
  return <section className="overview" aria-label="Vendor review">
    <div>
      <div className="kicker">{d.packet_id} &nbsp; / &nbsp; {d.data_class.toUpperCase()} DATA</div>
      <div className="picker">
        <select value={d.packet_id} aria-label="Vendor packet" disabled={busy}
          onChange={e => call('open_vendoraudit', { packet_id: e.target.value })}>
          {d.vendors.map(v => <option key={v.packet_id} value={v.packet_id}>{v.vendor}</option>)}
        </select>
        <Icon name="down" />
      </div>
      <div className="service">{d.service}</div>
    </div>
    <div className="metrics" aria-live="polite">
      <div>
        <span>Score</span>
        <strong data-testid="score">{d.score}<small>/100</small></strong>
        <div className="track"><i style={{ width: d.score + '%' }} /></div>
        <b className="risk">{d.band}</b>
      </div>
      <div>
        <span>Verified</span>
        <strong data-testid="verified">{d.verified_quotes} <small>/ {d.total_questions}</small></strong>
        <div className="track good"><i style={{ width: d.verified_quotes / d.total_questions * 100 + '%' }} /></div>
        <b>Quotes</b>
      </div>
      <div>
        <span>Injections</span>
        <strong>{d.injections_blocked} <small>blocked</small></strong>
        <div className="track warn"><i style={{ width: d.injections_blocked / d.total_questions * 100 + '%' }} /></div>
        <b>{d.quarantine.length} lines held</b>
      </div>
    </div>
  </section>;
}

export function Folio({ data, call, busy, notice, error, attach, send }: Props) {
  const props = { data, call, busy };
  const active = data.activeTab;
  const conversation = (attach || send) && <aside aria-label="Conversation" className="actions">
    {attach && <button disabled={busy} onClick={attach}>Attach summary to next message</button>}
    {send && <button disabled={busy} onClick={send}>Send finding to chat</button>}
  </aside>;
  const select = (tab: typeof active) => {
    if (tab === active || busy) return;
    if (tab === 'crosswalk') call('app_compose_crosswalk', { packet_id: data.packet_id });
    else call('open_vendoraudit', { tab, packet_id: data.packet_id });
  };

  return <>
    <header>
      <div className="mast">
        <h1><span className="seal"><Icon name="folio" /></span>VendorAuditAI</h1>
        <span className="revision" role="status">rev #{data.revision}</span>
        <nav role="tablist" aria-label="Workspace">
          {tabs.map((tab, i) =>
            <button key={tab} id={tab} role="tab" tabIndex={tab === active ? 0 : -1}
              aria-selected={tab === active} aria-controls="panel" onClick={() => select(tab)}
              onKeyDown={e => {
                const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
                if (next === undefined) return;
                e.preventDefault();
                const target = tabs[(next + tabs.length) % tabs.length];
                document.getElementById(target)?.focus();
                select(target);
              }}>
              <Icon name={tab} />{sections[tab]}
            </button>)}
        </nav>
      </div>
    </header>
    <main aria-busy={busy}>
      <Overview {...props} />
      {error && <p className="alert" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <div role="tabpanel" id="panel" aria-labelledby={active} key={data.packet_id}>
        {active === 'workbench' && <Workbench {...props}>{conversation}</Workbench>}
        {active === 'injection' && <Injection {...props} />}
        {active === 'crosswalk' && <Standards {...props} />}
        {active === 'policy' && <Policy {...props} />}
      </div>
      {active !== 'workbench' && conversation}
      <footer>Synthetic evidence · Seed {data.seed}</footer>
    </main>
  </>;
}
