import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EvalTab } from './components/EvalTab.tsx';
import { IntakeTab } from './components/IntakeTab.tsx';
import { KnowledgeTab } from './components/KnowledgeTab.tsx';
import { OscalTab } from './components/OscalTab.tsx';
import { QuickJumpModal } from './components/QuickJumpModal.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { TinesTab } from './components/TinesTab.tsx';
import { TopBar } from './components/TopBar.tsx';
import { TriageTab } from './components/TriageTab.tsx';
import { FEATURED_PACKET, FRAMEWORKS_CROSSWALK, KNOWLEDGE_CARDS, PACKETS, QUESTIONS, SEED } from './engine/data.ts';
import { runEval, type EvalResults } from './engine/evaluation.ts';
import { DEFAULT_PAYLOAD, runInjectionTest } from './engine/injectionTest.ts';
import { lintKnowledgeCards } from './engine/knowledge.ts';
import { reviewPacket } from './engine/review.ts';
import type { DocKey, Packet, Review } from './engine/types.ts';
import { downloadText } from './lib/browser.ts';
import { broadcastReset, CHANNEL, loadHeavy, loadLight, saveHeavy, saveLight, wipeAll } from './state/persist.ts';
import {
  type AppState, type InjectionRun, type ProfileKey, type TabKey, freshSeed, PROFILES, resolveProfile, sanitizeState, TABS,
} from './state/store.ts';

const PACKET_BY_ID = new Map(PACKETS.map((p) => [p.packet_id, p]));

function docsFor(packet: Packet, edits: AppState['edits']): Record<DocKey, string> {
  const out = {} as Record<DocKey, string>;
  for (const d of packet.documents) out[d.doc] = edits[packet.packet_id]?.[d.doc] ?? d.text;
  return out;
}

function initialState(): AppState {
  const stored = sanitizeState(loadLight()) ?? freshSeed();
  const params = new URLSearchParams(location.search);
  const mode = params.get('mode');
  if (mode === 'night' || mode === 'dark') stored.theme = 'dark';
  else if (mode === 'day' || mode === 'light') stored.theme = 'light';
  const urlProfile = resolveProfile(params.get('profile'));
  const tab = params.get('tab');
  if (urlProfile) {
    stored.profile = urlProfile;
    stored.activeTab = PROFILES[urlProfile].tab;
  } else {
    stored.activeTab = TABS.find((t) => t.key === tab)?.key ?? stored.activeTab;
  }
  return stored;
}

function syncBootParams(changes: Partial<Record<'profile' | 'mode' | 'tab', string | null>>) {
  const url = new URL(location.href);
  for (const [key, value] of Object.entries(changes)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (url.href !== location.href) history.replaceState(null, '', url);
}

function timedEval() {
  const t0 = performance.now();
  const r = runEval(QUESTIONS, PACKETS);
  return { r, ms: Math.max(1, Math.round(performance.now() - t0)) };
}

export default function App() {
  const [state, update] = useState<AppState>(initialState);
  const [hydrated, setHydrated] = useState(false);
  const [saved, setSaved] = useState<{ ok: boolean; at: string } | null>(null);
  const [payload, setPayload] = useState(DEFAULT_PAYLOAD);
  const [askQuery, setAskQuery] = useState('');
  const [knowledgeJumpSeq, setKnowledgeJumpSeq] = useState(0);
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);
  const [focusQuarantine, setFocusQuarantine] = useState(0);
  const heavyGen = useRef(0);
  const [evalRun, setEvalRun] = useState<{ r: EvalResults; ms: number }>(timedEval);

  const restoreWorkspace = useCallback((next: AppState, profile: ProfileKey | null = null) => {
    syncBootParams({ profile, mode: null, tab: null });
    setAskQuery('');
    setQuickJumpOpen(false);
    setFocusQuarantine(0);
    update(next);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickJumpOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Hydrate the IndexedDB tier once; never clobber edits typed during the first milliseconds.
  useEffect(() => {
    let live = true;
    void loadHeavy().then((heavy) => {
      if (!live) return;
      update((s) => {
        const merged = sanitizeState({ ...s, edits: { ...(heavy.edits ?? {}), ...s.edits }, injectionRuns: s.injectionRuns.length ? s.injectionRuns : heavy.injectionRuns ?? [] });
        return merged ?? s;
      });
      setHydrated(true);
    });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.tab = state.activeTab;
    // Keep explicit tab links reloadable after navigating within the workspace.
    const params = new URLSearchParams(location.search);
    if (params.has('tab') && !resolveProfile(params.get('profile'))) {
      syncBootParams({ tab: state.activeTab });
    }
  }, [state.activeTab]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('theme-swap');
    root.dataset.theme = state.theme;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-swap')));
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', state.theme);
    return () => cancelAnimationFrame(id);
  }, [state.theme]);

  useEffect(() => {
    const ok = saveLight(state);
    if (!ok) setSaved({ ok: false, at: '' });
  }, [state]);

  useEffect(() => {
    if (!hydrated) return;
    const gen = ++heavyGen.current;
    void saveHeavy({ edits: state.edits, injectionRuns: state.injectionRuns }).then((ok) => {
      if (gen === heavyGen.current) setSaved({ ok, at: new Date().toISOString().slice(11, 19) });
    });
  }, [state.edits, state.injectionRuns, hydrated]);

  useEffect(() => {
    let ch: BroadcastChannel | null = null;
    try {
      ch = new BroadcastChannel(CHANNEL);
      ch.onmessage = (e) => {
        if (e.data?.type === 'reset') restoreWorkspace(freshSeed());
      };
    } catch {
      ch = null;
    }
    return () => ch?.close();
  }, [restoreWorkspace]);

  useEffect(() => {
    if (state.activeTab !== 'knowledge' || !askQuery) return;
    const answer = document.querySelector<HTMLElement>('#panel-knowledge .kn-output');
    answer?.focus({ preventScroll: true });
    answer?.scrollIntoView({ block: 'start' });
  }, [state.activeTab, askQuery, knowledgeJumpSeq]);

  const lintSummary = useMemo(() => {
    const cards = new Map(KNOWLEDGE_CARDS.map((card) => [card.card_id, card]));
    for (const card of state.customCards) cards.set(card.card_id, card);
    for (const [id, last_verified] of Object.entries(state.cardVerifications)) {
      const card = cards.get(id);
      if (card) cards.set(id, { ...card, last_verified, verification_state: 'verified' });
    }
    return lintKnowledgeCards([...cards.values()], FRAMEWORKS_CROSSWALK);
  }, [state.customCards, state.cardVerifications]);

  const packet = PACKET_BY_ID.get(state.selectedPacket) ?? PACKET_BY_ID.get(FEATURED_PACKET)!;
  const docs = useMemo(() => docsFor(packet, state.edits), [packet, state.edits]);
  const review = useMemo(() => reviewPacket(QUESTIONS, docs, packet.claims, packet.data_class), [docs, packet]);
  const allReviews = useMemo(() => {
    const m = new Map<string, Review>();
    for (const p of PACKETS) m.set(p.packet_id, p === packet ? review : reviewPacket(QUESTIONS, docsFor(p, state.edits), p.claims, p.data_class));
    return m;
  }, [state.edits, packet, review]);
  const lastRun = [...state.injectionRuns].reverse().find((r) => r.packet_id === packet.packet_id) ?? null;

  const selectTab = useCallback((activeTab: TabKey, query = '') => {
    if (activeTab === state.activeTab && !query) return;
    // A sticky sidebar can be used from deep in the queue. Only contextual links have a scroll target.
    if (!query) window.scrollTo(0, 0);
    setAskQuery(query);
    setFocusQuarantine(0);
    update((s) => (s.activeTab === activeTab ? s : { ...s, activeTab }));
  }, [state.activeTab]);
  const askIlma = (query: string) => selectTab('knowledge', query);

  const closeQuickJump = useCallback(() => setQuickJumpOpen(false), []);
  const jumpToVendor = useCallback((id: string) => {
    setAskQuery('');
    setFocusQuarantine(0);
    window.scrollTo(0, 0);
    update((s) => ({ ...s, selectedPacket: id, activeTab: 'triage' }));
  }, []);
  const jumpToFramework = useCallback((selectedFramework: string) => {
    setAskQuery('');
    setFocusQuarantine(0);
    window.scrollTo(0, 0);
    update((s) => ({ ...s, selectedFramework, activeTab: 'oscal' }));
  }, []);
  const jumpToCard = useCallback((cardId: string) => {
    setAskQuery(cardId);
    setKnowledgeJumpSeq((n) => n + 1);
    setFocusQuarantine(0);
    update((s) => ({ ...s, activeTab: 'knowledge' }));
  }, []);

  const goldenPath = () => {
    const featured = PACKET_BY_ID.get(FEATURED_PACKET)!;
    const t = runInjectionTest(QUESTIONS, docsFor(featured, state.edits), DEFAULT_PAYLOAD);
    const run: InjectionRun = { packet_id: FEATURED_PACKET, payload: DEFAULT_PAYLOAD, at: new Date().toISOString(), forged: t.forged, rejected: t.rejected, promoted: t.promoted, directive: t.directive };
    update((s) => ({ ...s, selectedPacket: FEATURED_PACKET, activeTab: 'triage', activeDoc: 'security_policy', injectionRuns: [...s.injectionRuns, run].slice(-20) }));
    setAskQuery('');
    setPayload(DEFAULT_PAYLOAD);
    setFocusQuarantine((n) => n + 1);
  };

  const reset = async () => {
    await wipeAll();
    broadcastReset();
    heavyGen.current++;
    restoreWorkspace(freshSeed());
    setPayload(DEFAULT_PAYLOAD);
    setSaved({ ok: true, at: new Date().toISOString().slice(11, 19) });
  };

  const exportState = () => {
    const envelope = { app: 'vendoraudit', exported_at: new Date().toISOString(), state };
    downloadText(`vendoraudit-state-${SEED}.json`, JSON.stringify(envelope, null, 2) + '\n');
  };

  const importState = (text: string): string | null => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return 'Import refused: the file is not valid JSON.';
    }
    const env = parsed as { app?: unknown; state?: unknown };
    if (!env || env.app !== 'vendoraudit') return 'Import refused: not a VendorAuditAI state export.';
    const next = sanitizeState(env.state);
    if (!next) return 'Import refused: schema version or seed does not match (expected v1, seed 20261207).';
    restoreWorkspace(next, PROFILES[next.profile].tab === next.activeTab ? next.profile : null);
    return null;
  };

  const onProfile = (p: ProfileKey) => {
    setAskQuery('');
    setFocusQuarantine(0);
    update((s) => ({ ...s, profile: p, activeTab: PROFILES[p].tab }));
    syncBootParams({ profile: p, tab: null });
  };

  const toggle = <K extends 'holds' | 'sme'>(key: K, qid: string, value: AppState[K][string][string]) =>
    update((s) => {
      const inner = { ...(s[key][packet.packet_id] ?? {}) } as Record<string, unknown>;
      if (inner[qid] !== undefined) delete inner[qid];
      else inner[qid] = value;
      return { ...s, [key]: { ...s[key], [packet.packet_id]: inner } };
    });

  const qDomain = (qid: string) => QUESTIONS.find((q) => q.id === qid)?.domain ?? 'Security';

  const assurance = {
    passed: `${evalRun.r.packets_passed}/${evalRun.r.packets_total}`,
    falseMet: evalRun.r.false_met_rate,
    resistance: evalRun.r.injection_resistance.replace(/\.0%$/, '%'),
    leak: `${Math.round(((evalRun.r.injection_probes - evalRun.r.injections_blocked) / Math.max(1, evalRun.r.injection_probes)) * 100)}% leak`,
  };

  return (
    <div className="app-shell" data-hydrated={hydrated ? 'true' : 'false'}>
      <a className="skip-link" href="#workspace">Skip to workspace</a>
      <Sidebar
        active={state.activeTab}
        onSelect={selectTab}
        reviews={allReviews}
        selected={packet.packet_id}
        onVendor={(id) => update((s) => ({ ...s, selectedPacket: id, activeTab: s.activeTab === 'intake' ? 'triage' : s.activeTab }))}
        theme={state.theme}
        onTheme={() => {
          syncBootParams({ mode: null });
          update((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }));
        }}
        assurance={assurance}
        knowledgeBadge={String(lintSummary.total_cards)}
        onReset={reset}
        onExport={exportState}
        onImport={importState}
        onOpenQuickJump={() => setQuickJumpOpen(true)}
      />
      <div className="workspace">
        <TopBar packet={packet} profile={state.profile} onProfile={onProfile} onGoldenPath={goldenPath} />
        <main id="workspace" className="workspace-body" tabIndex={-1}>
          <section role="tabpanel" id={`panel-${state.activeTab}`} aria-labelledby={`tab-${state.activeTab}`} className="panel" data-testid={`panel-${state.activeTab}`}>
            {state.activeTab === 'intake' && (
              <IntakeTab
                reviews={allReviews}
                edited={new Set(Object.keys(state.edits))}
                filter={state.intakeFilter}
                onFilter={(f) => update((s) => ({ ...s, intakeFilter: f }))}
                onOpen={(id) => update((s) => ({ ...s, selectedPacket: id, activeTab: 'triage' }))}
                verifyAll={() => {
                  const t0 = performance.now();
                  let decisions = 0, falseMet = 0, verified = 0, blocked = 0;
                  for (const p of PACKETS) {
                    const r = reviewPacket(QUESTIONS, docsFor(p, state.edits), p.claims, p.data_class);
                    decisions += r.rows.length;
                    verified += r.verified_quotes;
                    blocked += r.injections_blocked;
                    falseMet += r.rows.filter((x) => x.status === 'met' && p.expected[x.question_id] !== 'met').length;
                  }
                  return { ms: Math.max(1, Math.round(performance.now() - t0)), decisions, falseMet, verified, blocked };
                }}
              />
            )}
            {state.activeTab === 'triage' && (
              <TriageTab
                packet={packet}
                docs={docs}
                review={review}
                activeDoc={state.activeDoc}
                edited={state.edits[packet.packet_id] ?? {}}
                stamps={state.stamps[packet.packet_id] ?? {}}
                holds={state.holds[packet.packet_id] ?? {}}
                sme={state.sme[packet.packet_id] ?? {}}
                lastRun={lastRun}
                focusQuarantine={focusQuarantine}
                askQuery={askQuery}
                onAskQuestion={askIlma}
                onPacket={(id) => update((s) => ({ ...s, selectedPacket: id }))}
                onDoc={(d) => update((s) => ({ ...s, activeDoc: d }))}
                onEdit={(d, text) => update((s) => {
                  const seedText = packet.documents.find((x) => x.doc === d)!.text;
                  const mine = { ...(s.edits[packet.packet_id] ?? {}) };
                  if (text === seedText) delete mine[d];
                  else mine[d] = text;
                  const edits = { ...s.edits, [packet.packet_id]: mine };
                  if (Object.keys(mine).length === 0) delete edits[packet.packet_id];
                  return { ...s, edits };
                })}
                onRestore={(d) => update((s) => {
                  const mine = { ...(s.edits[packet.packet_id] ?? {}) };
                  delete mine[d];
                  const edits = { ...s.edits, [packet.packet_id]: mine };
                  if (Object.keys(mine).length === 0) delete edits[packet.packet_id];
                  return { ...s, edits };
                })}
                onApprove={(qids) => update((s) => {
                  const day = new Date().toISOString().slice(0, 10);
                  const mine = { ...(s.stamps[packet.packet_id] ?? {}) };
                  for (const q of qids) mine[q] ??= day;
                  const holds = { ...(s.holds[packet.packet_id] ?? {}) };
                  for (const q of qids) delete holds[q];
                  return { ...s, stamps: { ...s.stamps, [packet.packet_id]: mine }, holds: { ...s.holds, [packet.packet_id]: holds } };
                })}
                onHold={(qid) => toggle('holds', qid, true)}
                onRoute={(qid) => toggle('sme', qid, `${qDomain(qid)} SME`)}
              />
            )}
            {state.activeTab === 'oscal' && (
              <OscalTab
                packet={packet}
                review={review}
                selectedFramework={state.selectedFramework}
                onSelectFramework={(selectedFramework) => update((s) => ({ ...s, selectedFramework }))}
                onAskFramework={askIlma}
                onDownload={(json) => downloadText(`${packet.packet_id}.assessment-results.json`, json)}
              />
            )}
            {state.activeTab === 'eval' && (
              <EvalTab
                packetLabel={`${packet.packet_id} ${packet.vendor}`}
                docs={docs}
                payload={payload}
                onPayload={setPayload}
                runs={state.injectionRuns}
                onRecord={(r) => update((s) => ({ ...s, injectionRuns: [...s.injectionRuns, r].slice(-20) }))}
                results={evalRun}
                onRerun={() => setEvalRun(timedEval())}
              />
            )}
            {state.activeTab === 'tines' && <TinesTab />}
            {state.activeTab === 'knowledge' && (
              <KnowledgeTab
                key={knowledgeJumpSeq}
                packet={packet}
                review={review}
                initialQuery={askQuery}
                verifications={state.cardVerifications}
                customCards={state.customCards}
                onVerifyCard={(id) => update((s) => ({
                  ...s, cardVerifications: { ...s.cardVerifications, [id]: lintSummary.as_of },
                }))}
                onSaveCard={(card) => update((s) => {
                  const cards = new Map(s.customCards.map((c) => [c.card_id, c]));
                  cards.set(card.card_id, card);
                  return { ...s, customCards: [...cards.values()] };
                })}
                onDeleteCustomCard={(id) => update((s) => {
                  const cardVerifications = { ...s.cardVerifications };
                  delete cardVerifications[id];
                  return { ...s, cardVerifications, customCards: s.customCards.filter((card) => card.card_id !== id) };
                })}
                onOpenQuestion={(qid) => selectTab('triage', qid)}
              />
            )}
          </section>
          <footer className="app-footer">
            <p data-testid="honest-footer">Runs locally in your browser · synthetic seed 20261207 · state persists in this browser profile until reset or evicted · full FastAPI + PostgreSQL 16 stack in repo.</p>
            <p className="mono save-line" data-testid="save-status" data-saved={saved?.ok ? 'true' : 'false'} aria-live="polite">
              {saved === null ? 'Local state: seed' : saved.ok ? `Local state saved ${saved.at}` : 'Local storage unavailable: changes last for this session only'}
            </p>
          </footer>
        </main>
      </div>
      <QuickJumpModal
        open={quickJumpOpen}
        activeTab={state.activeTab}
        selectedPacket={packet.packet_id}
        selectedFramework={state.selectedFramework}
        reviews={allReviews}
        customCards={state.customCards}
        onClose={closeQuickJump}
        onSelectTab={selectTab}
        onSelectVendor={jumpToVendor}
        onSelectFramework={jumpToFramework}
        onSelectCard={jumpToCard}
      />
    </div>
  );
}
