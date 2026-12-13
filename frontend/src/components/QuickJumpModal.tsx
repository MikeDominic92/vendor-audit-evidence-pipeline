import { useEffect, useMemo, useRef, useState } from 'react';
import { FRAMEWORKS, KNOWLEDGE_CARDS, PACKETS } from '../engine/data.ts';
import { asciiLower } from '../engine/text.ts';
import type { KnowledgeCard, Review } from '../engine/types.ts';
import { TABS, type TabKey } from '../state/store.ts';
import {
  BookIcon, CloseIcon, FlowIcon, LabIcon, MapIcon, PortfolioIcon, SearchIcon, ShieldIcon, WorkbenchIcon,
} from './Icons.tsx';
import { BAND_TONE } from './Viz.tsx';

const TAB_ICON: Record<TabKey, typeof PortfolioIcon> = {
  intake: PortfolioIcon,
  triage: WorkbenchIcon,
  oscal: MapIcon,
  eval: LabIcon,
  tines: FlowIcon,
  knowledge: BookIcon,
};

type GroupKey = 'tabs' | 'vendors' | 'standards' | 'cards';

interface JumpItem {
  id: string;
  group: GroupKey;
  title: string;
  subtitle: string;
  code: string;
  badge?: string;
  tone?: string;
  tabKey?: TabKey;
  blockedCount?: number;
  searchText: string;
  onChoose: () => void;
}

const GROUP_LABEL: Record<GroupKey, string> = {
  tabs: 'Workspace sections',
  vendors: 'Vendor packets',
  standards: 'Compliance standards',
  cards: 'Policy Q&A cards',
};

const GROUP_ORDER: GroupKey[] = ['tabs', 'vendors', 'standards', 'cards'];

interface Props {
  open: boolean;
  activeTab: TabKey;
  selectedPacket: string;
  selectedFramework: string;
  reviews: Map<string, Review>;
  customCards: KnowledgeCard[];
  onClose: () => void;
  onSelectTab: (tab: TabKey) => void;
  onSelectVendor: (packetId: string) => void;
  onSelectFramework: (frameworkId: string) => void;
  onSelectCard: (cardId: string) => void;
}

export function QuickJumpModal(p: Props) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const restoreRef = useRef<HTMLElement | null>(null);
  const chosenRef = useRef(false);

  const allCards = useMemo(() => {
    const merged = new Map(KNOWLEDGE_CARDS.map((card) => [card.card_id, card]));
    for (const card of p.customCards) merged.set(card.card_id, card);
    return [...merged.values()];
  }, [p.customCards]);

  const allItems = useMemo<JumpItem[]>(() => {
    const items: JumpItem[] = [];

    for (const t of TABS) {
      items.push({
        id: `tab:${t.key}`,
        group: 'tabs',
        title: t.label,
        subtitle: t.key === p.activeTab ? 'Current section' : 'Workspace tab',
        code: t.num,
        tabKey: t.key,
        searchText: asciiLower(`${t.num} ${t.label} ${t.short} ${t.key} tab workspace section`),
        onChoose: () => p.onSelectTab(t.key),
      });
    }

    for (const pk of PACKETS) {
      const review = p.reviews.get(pk.packet_id);
      const score = review?.risk.score ?? '--';
      const band = review?.risk.band ?? 'Moderate Risk';
      const tone = BAND_TONE[band];
      items.push({
        id: `vendor:${pk.packet_id}`,
        group: 'vendors',
        title: pk.vendor,
        subtitle: `${pk.domain} · ${band}`,
        code: pk.packet_id,
        badge: `${score}/100`,
        tone,
        blockedCount: review?.injections_blocked ?? 0,
        searchText: asciiLower(`${pk.packet_id} ${pk.vendor} ${pk.domain} ${pk.service} ${pk.data_class} ${band} ${score}`),
        onChoose: () => p.onSelectVendor(pk.packet_id),
      });
    }

    for (const fw of FRAMEWORKS) {
      items.push({
        id: `framework:${fw.id}`,
        group: 'standards',
        title: fw.short_name,
        subtitle: `${fw.title} · ${fw.jurisdiction}`,
        code: fw.id,
        badge: fw.id === p.selectedFramework ? 'Active' : fw.family,
        searchText: asciiLower(`${fw.id} ${fw.short_name} ${fw.title} ${fw.family} ${fw.jurisdiction} ${fw.edition}`),
        onChoose: () => p.onSelectFramework(fw.id),
      });
    }

    for (const card of allCards) {
      items.push({
        id: `card:${card.card_id}`,
        group: 'cards',
        title: card.title,
        subtitle: `${card.domain} · ${card.owner}`,
        code: card.card_id,
        badge: card.question_ids.slice(0, 2).join(', '),
        searchText: asciiLower(`${card.card_id} ${card.title} ${card.domain} ${card.owner} ${card.summary} ${card.tags.join(' ')} ${card.question_ids.join(' ')} ${card.framework_ids.join(' ')}`),
        onChoose: () => p.onSelectCard(card.card_id),
      });
    }

    return items;
  }, [p.activeTab, p.reviews, p.selectedFramework, p.onSelectTab, p.onSelectVendor, p.onSelectFramework, p.onSelectCard, allCards]);

  const filtered = useMemo(() => {
    const tokens = asciiLower(query.trim()).split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return allItems;
    return allItems.filter((item) => tokens.every((tok) => item.searchText.includes(tok)));
  }, [allItems, query]);

  const grouped = useMemo(() => {
    const byGroup = new Map<GroupKey, { item: JumpItem; flatIndex: number }[]>();
    filtered.forEach((item, flatIndex) => {
      const list = byGroup.get(item.group) ?? [];
      list.push({ item, flatIndex });
      byGroup.set(item.group, list);
    });
    return GROUP_ORDER
      .map((key) => ({ key, label: GROUP_LABEL[key], entries: byGroup.get(key) ?? [] }))
      .filter((g) => g.entries.length > 0);
  }, [filtered]);

  const safeIndex = filtered.length > 0 ? Math.min(activeIndex, filtered.length - 1) : -1;

  useEffect(() => {
    if (!p.open) return;
    chosenRef.current = false;
    restoreRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setQuery('');
    setActiveIndex(0);
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    const onDocKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        p.onClose();
      }
    };
    document.addEventListener('keydown', onDocKey);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onDocKey);
      if (!chosenRef.current && restoreRef.current?.isConnected) {
        restoreRef.current.focus();
      }
    };
  }, [p.open, p.onClose]);

  useEffect(() => {
    if (!p.open || safeIndex < 0) return;
    itemRefs.current[safeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [p.open, safeIndex]);

  if (!p.open) return null;

  function choose(item: JumpItem) {
    chosenRef.current = true;
    p.onClose();
    item.onChoose();
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      p.onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length > 0) setActiveIndex((i) => (i + 1) % filtered.length);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length > 0) setActiveIndex((i) => (i - 1 + filtered.length) % filtered.length);
      return;
    }
    if (e.key === 'Enter' && safeIndex >= 0 && document.activeElement === inputRef.current) {
      e.preventDefault();
      choose(filtered[safeIndex]);
      return;
    }
    if (e.key === 'Tab' && dialogRef.current) {
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>(
        'input:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )];
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) p.onClose(); }}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Quick jump search"
        className="qjump-dialog"
        data-testid="quick-jump-modal"
        onKeyDown={handleKeyDown}
      >
        <div className="qjump-head">
          <div className="qjump-input-wrap">
            <SearchIcon className="qjump-search-icon" />
            <input
              ref={inputRef}
              type="search"
              className="qjump-input"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setActiveIndex(0); }}
              placeholder="Jump to tab, vendor, standard, or policy card..."
              aria-label="Search tabs, vendors, standards, and policy cards"
              autoComplete="off"
              spellCheck={false}
              data-testid="quick-jump-input"
            />
          </div>
          <button
            type="button"
            className="icon-btn modal-close-btn"
            aria-label="Close quick jump search"
            onClick={p.onClose}
          >
            <CloseIcon />
          </button>
        </div>

        <p className="visually-hidden" role="status" aria-live="polite">
          {filtered.length === 0 ? 'No matching workspace items.' : `${filtered.length} matching workspace items.`}
        </p>

        <div className="qjump-body" data-testid="quick-jump-results">
          {grouped.length === 0 ? (
            <div className="qjump-empty">
              <p>No workspace tabs, vendor packets, standards, or policy cards match &ldquo;{query.trim()}&rdquo;.</p>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setQuery(''); setActiveIndex(0); inputRef.current?.focus(); }}>
                Clear search
              </button>
            </div>
          ) : (
            grouped.map((group) => (
              <section key={group.key} className="qjump-group" aria-labelledby={`qjump-h-${group.key}`}>
                <div className="qjump-group-head">
                  <h2 id={`qjump-h-${group.key}`} className="qjump-group-title">{group.label}</h2>
                  <span className="qjump-group-count mono">{group.entries.length}</span>
                </div>
                <ul className="qjump-list">
                  {group.entries.map(({ item, flatIndex }) => {
                    const isActive = flatIndex === safeIndex;
                    const Icon = item.tabKey ? TAB_ICON[item.tabKey] : null;
                    const isCurrentVendor = item.group === 'vendors' && item.code === p.selectedPacket;
                    return (
                      <li key={item.id}>
                        <button
                          ref={(el) => { itemRefs.current[flatIndex] = el; }}
                          type="button"
                          className={`qjump-item${isActive ? ' is-active' : ''}`}
                          aria-current={isCurrentVendor || (item.tabKey === p.activeTab) ? 'true' : undefined}
                          onMouseEnter={() => setActiveIndex(flatIndex)}
                          onClick={() => choose(item)}
                        >
                          <span className="qjump-lead" aria-hidden="true">
                            {Icon ? (
                              <Icon className="qjump-item-icon" />
                            ) : item.tone ? (
                              <span className={`risk-dot tone-${item.tone}`} />
                            ) : item.group === 'standards' ? (
                              <MapIcon className="qjump-item-icon" />
                            ) : (
                              <BookIcon className="qjump-item-icon" />
                            )}
                          </span>
                          <span className="qjump-main">
                            <span className="qjump-title-row">
                              <span className="qjump-code mono">{item.code}</span>
                              <span className="qjump-title">{item.title}</span>
                              {item.blockedCount ? (
                                <span className="vi-shield" title={`${item.blockedCount} injections blocked`}>
                                  <ShieldIcon />
                                </span>
                              ) : null}
                            </span>
                            <span className="qjump-sub">{item.subtitle}</span>
                          </span>
                          {item.badge && (
                            <span className={`qjump-meta${item.group === 'vendors' ? ' mono' : ''}`}>{item.badge}</span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </div>

        <div className="qjump-foot">
          <span className="qjump-hint"><kbd>Up</kbd>/<kbd>Down</kbd> Navigate</span>
          <span className="qjump-hint"><kbd>Enter</kbd> Open</span>
          <span className="qjump-hint"><kbd>Esc</kbd> Close</span>
          <span className="qjump-total mono">{filtered.length} / {allItems.length}</span>
        </div>
      </div>
    </div>
  );
}
