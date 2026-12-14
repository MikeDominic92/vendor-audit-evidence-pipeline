import { useEffect, useMemo, useRef, useState } from 'react';
import { PACKETS } from '../engine/data.ts';
import { asciiLower } from '../engine/text.ts';
import type { Review } from '../engine/types.ts';
import type { TabKey, Theme } from '../state/store.ts';
import { TABS } from '../state/store.ts';
import {
  BookIcon, BrandMark, CloseIcon, FlowIcon, LabIcon, ListIcon, MapIcon, MoonIcon, PortfolioIcon, SearchIcon, ShieldIcon, SunIcon, WorkbenchIcon,
} from './Icons.tsx';
import { UtilityMenu } from './UtilityMenu.tsx';
import { BAND_TONE } from './Viz.tsx';

const TAB_ICON: Record<TabKey, typeof PortfolioIcon> = {
  intake: PortfolioIcon, triage: WorkbenchIcon, oscal: MapIcon, eval: LabIcon, tines: FlowIcon, knowledge: BookIcon,
};
const TAB_GROUP: Partial<Record<TabKey, string>> = {
  intake: 'PORTFOLIO & REVIEW',
  oscal: 'STANDARDS & TESTING',
  tines: 'AUTOMATION & POLICY',
};
const COMPACT_NAV = '(max-width: 960px)';

export interface Assurance { passed: string; falseMet: string; resistance: string; leak: string }

interface Props {
  active: TabKey;
  onSelect: (t: TabKey) => void;
  reviews: Map<string, Review>;
  selected: string;
  onVendor: (id: string) => void;
  theme: Theme;
  onTheme: () => void;
  assurance: Assurance;
  knowledgeBadge?: string;
  onReset: () => Promise<void>;
  onExport: () => void;
  onImport: (text: string) => string | null;
  onOpenQuickJump: () => void;
}

export function Sidebar(p: Props) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [query, setQuery] = useState('');
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [horizontal, setHorizontal] = useState(() => window.matchMedia?.(COMPACT_NAV).matches ?? false);
  const menuRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const badges: Record<TabKey, string> = {
    intake: String(PACKETS.length),
    triage: '40',
    oscal: '35',
    eval: p.assurance.leak,
    tines: '',
    knowledge: String(p.knowledgeBadge ?? '14'),
  };

  function onKey(e: React.KeyboardEvent, i: number) {
    let next = -1;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (i + 1) % TABS.length;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TABS.length - 1;
    if (next >= 0) {
      e.preventDefault();
      p.onSelect(TABS[next].key);
      refs.current[next]?.focus();
    }
  }

  const vendors = useMemo(() => {
    const q = asciiLower(query.trim());
    return PACKETS.filter((pk) => !q || asciiLower(`${pk.vendor} ${pk.packet_id} ${pk.domain} ${pk.service}`).includes(q));
  }, [query]);

  useEffect(() => {
    const media = window.matchMedia?.(COMPACT_NAV);
    if (!media) return;
    const onChange = () => setHorizontal(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.rail = collapsed ? 'collapsed' : 'expanded';
    return () => { delete document.documentElement.dataset.rail; };
  }, [collapsed]);

  useEffect(() => {
    if (!drawer) return;
    searchRef.current?.focus();
    const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onEsc);
    return () => document.removeEventListener('keydown', onEsc);
  }, [drawer]);

  function close() {
    setDrawer(false);
    menuRef.current?.focus();
  }

  return (
    <aside className={`sidebar proto-a-rail${drawer ? ' drawer-open' : ''}${collapsed ? ' is-collapsed' : ''}`} aria-label="Workspace">
      <div className="sb-brand">
        <BrandMark className="brand-mark" />
        <div className="brand-text">
          <h1 className="wordmark">VendorAuditAI</h1>
          <span className="serial mono ws-pill">35-Standard Gate</span>
        </div>
        <button
          type="button"
          className="icon-btn rail-collapse-btn"
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
          title={collapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
          onClick={() => setCollapsed((c) => !c)}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {collapsed ? (
              <><path d="M3 3v10" /><path d="M6.5 8h6.5M10 5l3 3-3 3" /></>
            ) : (
              <><path d="M13 3v10" /><path d="M9.5 8H3M6 5L3 8l3 3" /></>
            )}
          </svg>
        </button>
      </div>

      <div className="rail-search-wrap">
        <button
          type="button"
          className="rail-search-btn"
          onClick={p.onOpenQuickJump}
          title="Go to... (Ctrl+K)"
          data-testid="quick-jump-trigger"
        >
          <SearchIcon className="rail-search-icon" />
          <span className="qjump-label">Go to...</span>
          <kbd className="qjump-kbd" aria-hidden="true">Ctrl K</kbd>
        </button>
      </div>

      <nav className="sb-nav" aria-label="Workspace sections">
        <div role="tablist" aria-orientation={horizontal ? 'horizontal' : 'vertical'} aria-label="Workspace sections" className="nav-list">
          {TABS.map((t, i) => {
            const Icon = TAB_ICON[t.key];
            return (
              <button
                key={t.key}
                ref={(el) => { refs.current[i] = el; }}
                type="button"
                role="tab"
                id={`tab-${t.key}`}
                data-group={TAB_GROUP[t.key]}
                aria-selected={p.active === t.key}
                aria-controls={`panel-${t.key}`}
                tabIndex={p.active === t.key ? 0 : -1}
                className="nav-tab"
                title={collapsed ? t.label : undefined}
                onClick={() => p.onSelect(t.key)}
                onKeyDown={(e) => onKey(e, i)}
              >
                <Icon className="nav-icon" />
                <span className="nav-label">{t.label}</span>
                <span className="nav-short">{t.short}</span>
                <span className="nav-badge">{badges[t.key]}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <div className="rail-vendor-trigger">
        <button
          ref={menuRef}
          type="button"
          className="ctl-btn rail-vendors-btn"
          aria-expanded={drawer}
          aria-controls="vendor-drawer"
          onClick={() => setDrawer((d) => !d)}
          title="Browse all 30 vendor packets"
        >
          <ListIcon />
          <span className="rail-vendors-text">Vendor roster ({PACKETS.length})</span>
        </button>
      </div>

      <button type="button" className="scrim" tabIndex={-1} aria-label="Close vendor list" onClick={close} />
      <section className="sb-vendors" id="vendor-drawer" aria-labelledby="vendors-h">
        <div className="sb-vendors-head">
          <h2 id="vendors-h" className="sb-label">Active vendors <span className="sb-count">{vendors.length}</span></h2>
          <button type="button" className="icon-btn drawer-close" onClick={close} aria-label="Close vendor list"><CloseIcon /></button>
        </div>
        <label className="sb-search">
          <SearchIcon />
          <input ref={searchRef} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${PACKETS.length} vendors...`} aria-label="Search vendors" autoComplete="off" spellCheck={false} data-testid="vendor-search" />
        </label>
        <ul className="vendor-list" data-testid="vendor-list">
          {vendors.map((pk) => {
            const r = p.reviews.get(pk.packet_id)!;
            const on = pk.packet_id === p.selected;
            return (
              <li key={pk.packet_id}>
                <button
                  type="button"
                  className="vendor-item"
                  aria-current={on ? 'true' : undefined}
                  onClick={() => { p.onVendor(pk.packet_id); setDrawer(false); }}
                  data-packet={pk.packet_id}
                >
                  <span className={`risk-dot tone-${BAND_TONE[r.risk.band]}`} aria-hidden="true" />
                  <span className="vi-main">
                    <span className="vi-name">{pk.vendor}</span>
                    <span className="vi-meta"><span className="mono">{pk.packet_id}</span><span className="visually-hidden">, {r.risk.band}</span>
                      {r.injections_blocked > 0 && (
                        <span className="vi-shield" title={`${r.injections_blocked} injections blocked`}><ShieldIcon /><span className="visually-hidden"> {r.injections_blocked} injections blocked</span></span>
                      )}
                    </span>
                  </span>
                  <span className="vi-score mono">{r.risk.score}</span>
                </button>
              </li>
            );
          })}
          {vendors.length === 0 && <li className="vi-empty">No vendors match.</li>}
        </ul>
      </section>

      <div className="sb-foot">
        <p className="assurance" aria-label="Synthetic benchmark assurance">
          <ShieldIcon className="assurance-icon" />
          <span>Synthetic benchmark: {p.assurance.passed} test packets graded accurately · {p.assurance.falseMet} false approvals · {p.assurance.resistance} blocked</span>
        </p>
        <div className="sb-actions">
          <button type="button" className="icon-btn menu-btn" aria-expanded={drawer} aria-controls="vendor-drawer" onClick={() => setDrawer((d) => !d)} aria-label="Open vendor list">
            <ListIcon />
          </button>
          <button type="button" className="ctl-btn theme-btn" aria-pressed={p.theme === 'dark'} onClick={p.onTheme} data-testid="theme-toggle" aria-label="Dark theme">
            {p.theme === 'dark' ? <SunIcon /> : <MoonIcon />}
            <span className="ctl-text">Dark theme</span>
            <span className="switch" aria-hidden="true"><span className="switch-knob" /></span>
          </button>
          <UtilityMenu onReset={p.onReset} onExport={p.onExport} onImport={p.onImport} />
        </div>
      </div>
    </aside>
  );
}
