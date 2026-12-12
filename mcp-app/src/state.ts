import {
  CMMC, DEFAULT_QUERY, DORA, FEATURED_PACKET, REV3, SEED, PRESETS,
  benchmark, knowledge, packetFor, policy, probe, questions, reviewFor, standards, vendors,
} from './engine-bridge.ts';

export const tabs = ['workbench', 'injection', 'crosswalk', 'policy'] as const;
type Tab = typeof tabs[number];
type InjectionRun = ReturnType<typeof probe> & { packet_id: string; payload: string };
type Selection = { selected: string; source: string; target: string };
type Session = {
  revision: number;
  selectedPacketId: string;
  activeTab: Tab;
  edits: Record<string, Partial<Record<string, string>>>;
  stamps: Record<string, Record<string, string>>;
  lastInjectionRun: InjectionRun | null;
  selection: Selection;
  query: string | null;
};

// One instance per stdio connection. A single command commits all its changes together.
export function createSession() {
  let state: Session = {
    revision: 1, selectedPacketId: FEATURED_PACKET, activeTab: 'workbench',
    edits: {}, stamps: {}, lastInjectionRun: null,
    selection: { selected: DORA, source: CMMC, target: REV3 }, query: null,
  };

  function commit(changes: Partial<Session>) {
    state = { ...state, ...changes, revision: state.revision + 1 };
  }

  function selectPacket(id: string, tab: Tab = state.activeTab) {
    packetFor(id);
    if (id !== state.selectedPacketId || tab !== state.activeTab) {
      commit({ selectedPacketId: id, activeTab: tab });
    }
  }

  function updateDocText(id: string, doc: string, text: string | undefined) {
    const packet = packetFor(id);
    if (!packet.documents.some(d => d.doc === doc)) throw new RangeError('Unknown document.');
    const edits = { ...state.edits[id] };
    if (text === undefined) delete edits[doc];
    else edits[doc] = text;
    // A stamp applies only to the evidence that was reviewed.
    const stamps = { ...state.stamps[id] };
    for (const claim of packet.claims) {
      if (claim.doc === doc) delete stamps[claim.question_id];
    }
    commit({
      selectedPacketId: id, activeTab: 'workbench',
      edits: { ...state.edits, [id]: edits }, stamps: { ...state.stamps, [id]: stamps },
    });
  }

  function restoreDoc(id: string, doc: string) {
    updateDocText(id, doc, undefined);
  }

  function approveRow(id: string, qid: string) {
    const { review } = reviewFor(id, state.edits[id]);
    if (!review.rows.some(row => row.question_id === qid && row.gate_verdict === 'verified')) {
      throw new RangeError('Only a verified quote can be approved.');
    }
    const stamps = { ...state.stamps[id], [qid]: 'rev #' + (state.revision + 1) };
    commit({ selectedPacketId: id, activeTab: 'workbench', stamps: { ...state.stamps, [id]: stamps } });
  }

  function recordInjection(run: InjectionRun) {
    packetFor(run.packet_id);
    commit({ selectedPacketId: run.packet_id, activeTab: 'injection', lastInjectionRun: run });
  }

  function runProbe(id: string, payload: string) {
    const { texts } = reviewFor(id, state.edits[id]);
    const result = { packet_id: id, payload, ...probe(texts, payload) };
    recordInjection(result);
    return { ...result, revision: state.revision };
  }

  function compose(id: string, selection: Selection) {
    const { review } = reviewFor(id, state.edits[id]);
    const { selected, source, target } = selection;
    const data = standards(review, selected, source, target);
    commit({ selectedPacketId: id, activeTab: 'crosswalk', selection });
    return { packet_id: id, revision: state.revision, ...data };
  }

  function ask(id: string, query: string, framework?: string) {
    const { packet, review } = reviewFor(id, state.edits[id]);
    const answer = policy(query, packet, review);
    const selection = { ...state.selection, selected: framework ?? state.selection.selected };
    const data = standards(review, selection.selected, selection.source, selection.target);
    commit({ selectedPacketId: id, activeTab: 'policy', query, selection });
    return { packet_id: id, revision: state.revision, ...answer, ...data };
  }

  function getSnapshot() {
    const { revision, selectedPacketId: id, activeTab, selection, lastInjectionRun, query } = state;
    const { packet, review, documents } = reviewFor(id, state.edits[id]);
    // Send only the current packet, even when all 30 have edits.
    return {
      revision, selectedPacketId: id, activeTab, packet_id: id, vendor: packet.vendor,
      service: packet.service, data_class: packet.data_class, seed: SEED, featuredPacket: FEATURED_PACKET,
      ...review, score: review.risk.score, band: review.risk.band, documents, questions, vendors,
      editedDocs: Object.keys(state.edits[id] ?? {}), stamps: state.stamps[id] ?? {},
      lastInjectionRun: lastInjectionRun?.packet_id === id ? lastInjectionRun : null,
      benchmark, presets: PRESETS, knowledge, defaultQuery: DEFAULT_QUERY,
      standards: activeTab === 'crosswalk' || activeTab === 'policy'
        ? standards(review, selection.selected, selection.source, selection.target) : null,
      policy: activeTab === 'policy' && query !== null ? policy(query, packet, review) : null,
    };
  }

  return {
    get selectedPacketId() { return state.selectedPacketId; },
    get selection() { return state.selection; },
    getSnapshot, selectPacket, updateDocText, restoreDoc, approveRow, recordInjection,
    runProbe, compose, ask,
  };
}

export type Workspace = ReturnType<ReturnType<typeof createSession>['getSnapshot']>;
export type ToolData = ReturnType<ReturnType<typeof createSession>['getSnapshot' | 'runProbe' | 'ask' | 'compose']>;
