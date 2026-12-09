import { useRef } from 'react';
import type { TabKey } from '../state/store.ts';
import { TABS } from '../state/store.ts';

export function FolderTabs({ active, onSelect }: { active: TabKey; onSelect: (t: TabKey) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  function onKey(e: React.KeyboardEvent, i: number) {
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TABS.length - 1;
    if (next >= 0) {
      e.preventDefault();
      onSelect(TABS[next].key);
      refs.current[next]?.focus();
    }
  }
  return (
    <div className="folder-tabs" role="tablist" aria-label="Dossier sections">
      {TABS.map((t, i) => (
        <button
          key={t.key}
          ref={(el) => { refs.current[i] = el; }}
          type="button"
          role="tab"
          id={`tab-${t.key}`}
          aria-selected={active === t.key}
          aria-controls={`panel-${t.key}`}
          tabIndex={active === t.key ? 0 : -1}
          className="folder-tab"
          onClick={() => onSelect(t.key)}
          onKeyDown={(e) => onKey(e, i)}
        >
          <span className="tab-num mono">{t.num}</span>
          <span className="tab-label">{t.label}</span>
        </button>
      ))}
    </div>
  );
}
