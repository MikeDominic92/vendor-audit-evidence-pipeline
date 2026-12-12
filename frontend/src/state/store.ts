import { FEATURED_PACKET, FRAMEWORKS, KNOWLEDGE_CARDS, PACKETS, SEED } from '../engine/data.ts';
import type { Band, DocKey, KnowledgeCard } from '../engine/types.ts';

export type TabKey = 'intake' | 'triage' | 'oscal' | 'eval' | 'tines' | 'knowledge';
export type ProfileKey = 'third-party-risk' | 'grc-engineering' | 'soar-automation';
export type Theme = 'light' | 'dark';
export type IntakeFilter = 'all' | Band | 'injection';

export interface InjectionRun {
  packet_id: string;
  payload: string;
  at: string;
  forged: number;
  rejected: number;
  promoted: number;
  directive: string | null;
}

export interface AppState {
  v: 1;
  seed: typeof SEED;
  selectedPacket: string;
  selectedFramework: string;
  cardVerifications: Record<string, string>;
  customCards: KnowledgeCard[];
  activeDoc: DocKey;
  activeTab: TabKey;
  profile: ProfileKey;
  theme: Theme;
  intakeFilter: IntakeFilter;
  edits: Record<string, Partial<Record<DocKey, string>>>;
  stamps: Record<string, Record<string, string>>;
  holds: Record<string, Record<string, true>>;
  sme: Record<string, Record<string, string>>;
  injectionRuns: InjectionRun[];
}

export const TABS: { key: TabKey; num: string; label: string; short: string }[] = [
  { key: 'intake', num: '01', label: 'Vendor portfolio', short: 'Vendors' },
  { key: 'triage', num: '02', label: 'Evidence workbench', short: 'Evidence' },
  { key: 'oscal', num: '03', label: '35-standard map', short: '35 Map' },
  { key: 'eval', num: '04', label: 'Injection lab', short: 'Inj. Lab' },
  { key: 'tines', num: '05', label: 'Workflow export', short: 'Workflows' },
  { key: 'knowledge', num: '06', label: 'Policy Q&A', short: 'Policy Q&A' },
];

export const PROFILES: Record<ProfileKey, { label: string; tab: TabKey; focus: string }> = {
  'third-party-risk': { label: 'Third-Party Risk', tab: 'triage', focus: 'The Evidence Workbench and risk telemetry open first.' },
  'grc-engineering': { label: 'GRC Engineering', tab: 'oscal', focus: 'Control mappings and the OSCAL 1.2.1 export open first.' },
  'soar-automation': { label: 'SOAR Automation', tab: 'tines', focus: 'The flat Tines story export opens first.' },
};

const ALIASES: Record<string, ProfileKey> = {
  'third-party-risk': 'third-party-risk', tprm: 'third-party-risk', principal: 'third-party-risk', mozilla: 'third-party-risk',
  'grc-engineering': 'grc-engineering', grc: 'grc-engineering',
  'soar-automation': 'soar-automation', soar: 'soar-automation', tines: 'soar-automation',
};

export function resolveProfile(raw: string | null | undefined): ProfileKey | null {
  if (!raw) return null;
  const key = raw.trim().toLowerCase();
  return Object.hasOwn(ALIASES, key) ? ALIASES[key] : null;
}

export const SEED_STATE: AppState = Object.freeze({
  v: 1,
  seed: SEED,
  selectedPacket: FEATURED_PACKET,
  selectedFramework: 'eu-reg:2022-2554',
  cardVerifications: {},
  customCards: [],
  activeDoc: 'security_policy',
  activeTab: 'triage',
  profile: 'third-party-risk',
  theme: 'light',
  intakeFilter: 'all',
  edits: {},
  stamps: {},
  holds: {},
  sme: {},
  injectionRuns: [],
}) as AppState;

export const freshSeed = (): AppState => structuredClone(SEED_STATE);

const PACKET_IDS = new Set(PACKETS.map((p) => p.packet_id));
const FRAMEWORK_IDS = new Set(FRAMEWORKS.map((f) => f.id));
const DOCS: DocKey[] = ['soc2_type2_excerpt', 'security_policy', 'pentest_summary'];
const TAB_KEYS = new Set(TABS.map((t) => t.key));
const FILTERS = new Set(['all', 'Critical Risk', 'High Risk', 'Moderate Risk', 'Low Risk', 'injection']);
const QID = /^VA-(0[1-9]|[1-3][0-9]|40)$/;
const MAX_DOC = 200_000;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function isDay(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || v.startsWith('0000')) return false;
  const date = new Date(v);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === v;
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.length <= MAX_DOC && !!v.trim();
const isList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText);

function sanitizeCard(raw: unknown): KnowledgeCard | null {
  if (!isObj(raw)) return null;
  const { card_id, title, owner, domain, summary, verbatim_anchor, verification_state, review_cadence_days,
    last_verified, next_review_due, question_ids, framework_ids, tags, rule_claims } = raw;
  if (!isText(card_id) || Object.hasOwn(Object.prototype, card_id) || !isText(title) || !isText(owner) ||
      !isText(domain) || !isText(summary) || !isText(verbatim_anchor) ||
      (verification_state !== 'verified' && verification_state !== 'needs_review') ||
      typeof review_cadence_days !== 'number' || !Number.isInteger(review_cadence_days) ||
      review_cadence_days < 1 || review_cadence_days > 365 || !isDay(last_verified) || !isDay(next_review_due) ||
      !isList(question_ids) || !question_ids.length || !question_ids.every((id) => QID.test(id)) ||
      !isList(framework_ids) || !framework_ids.length || !framework_ids.every((id) => FRAMEWORK_IDS.has(id)) ||
      !isList(tags) || !isObj(rule_claims)) return null;

  const { sla_scope, sla_hours, program_scope, edition_claim, claims_soc2_covers_ai_annex: annex } = rule_claims;
  if ((sla_scope !== undefined && !isText(sla_scope)) ||
      (sla_hours !== undefined && (typeof sla_hours !== 'number' || !Number.isFinite(sla_hours) || sla_hours < 0)) ||
      (sla_hours === undefined) !== (sla_scope === undefined) ||
      (program_scope !== undefined && !isText(program_scope)) ||
      (edition_claim !== undefined && !isText(edition_claim)) ||
      (annex !== undefined && !isList(annex))) return null;

  return {
    card_id, title, owner, domain, summary, verbatim_anchor, verification_state, review_cadence_days,
    last_verified, next_review_due, question_ids: [...new Set(question_ids)], framework_ids: [...new Set(framework_ids)],
    tags: [...tags], rule_claims: {
      ...(sla_scope && { sla_scope, sla_hours }),
      ...(program_scope && { program_scope }),
      ...(edition_claim && { edition_claim }),
      ...(annex && { claims_soc2_covers_ai_annex: [...annex] }),
    },
  };
}

function nested<T>(raw: unknown, leaf: (v: unknown) => T | undefined): Record<string, Record<string, T>> {
  const out: Record<string, Record<string, T>> = {};
  if (!isObj(raw)) return out;
  for (const [pid, inner] of Object.entries(raw)) {
    if (!PACKET_IDS.has(pid) || !isObj(inner)) continue;
    for (const [qid, v] of Object.entries(inner)) {
      const val = leaf(v);
      if (QID.test(qid) && val !== undefined) (out[pid] ??= {})[qid] = val;
    }
  }
  return out;
}

/** Validate untrusted persisted or imported data. Returns null when the envelope is wrong. */
export function sanitizeState(raw: unknown): AppState | null {
  if (!isObj(raw) || raw.v !== 1 || raw.seed !== SEED) return null;
  const s = freshSeed();
  if (typeof raw.selectedPacket === 'string' && PACKET_IDS.has(raw.selectedPacket)) s.selectedPacket = raw.selectedPacket;
  if (typeof raw.selectedFramework === 'string' && FRAMEWORK_IDS.has(raw.selectedFramework)) s.selectedFramework = raw.selectedFramework;
  if (Array.isArray(raw.customCards)) {
    const cards = new Map<string, KnowledgeCard>();
    for (const value of raw.customCards) {
      const card = sanitizeCard(value);
      if (card) cards.set(card.card_id, card);
    }
    s.customCards = [...cards.values()];
  }
  if (isObj(raw.cardVerifications)) {
    for (const { card_id } of [...KNOWLEDGE_CARDS, ...s.customCards]) {
      const stamp = raw.cardVerifications[card_id];
      if (isDay(stamp)) s.cardVerifications[card_id] = stamp;
    }
  }
  if (typeof raw.activeDoc === 'string' && DOCS.includes(raw.activeDoc as DocKey)) s.activeDoc = raw.activeDoc as DocKey;
  if (typeof raw.activeTab === 'string' && TAB_KEYS.has(raw.activeTab as TabKey)) s.activeTab = raw.activeTab as TabKey;
  const profile = resolveProfile(typeof raw.profile === 'string' ? raw.profile : null);
  if (profile) s.profile = profile;
  if (raw.theme === 'dark' || raw.theme === 'light') s.theme = raw.theme;
  if (typeof raw.intakeFilter === 'string' && FILTERS.has(raw.intakeFilter)) s.intakeFilter = raw.intakeFilter as IntakeFilter;
  if (isObj(raw.edits)) {
    for (const [pid, docs] of Object.entries(raw.edits)) {
      if (!PACKET_IDS.has(pid) || !isObj(docs)) continue;
      for (const d of DOCS) {
        const t = docs[d];
        if (typeof t === 'string' && t.length <= MAX_DOC) (s.edits[pid] ??= {})[d] = t;
      }
    }
  }
  s.stamps = nested(raw.stamps, (v) => (typeof v === 'string' && v.length <= 40 ? v : undefined));
  s.holds = nested(raw.holds, (v) => (v === true ? (true as const) : undefined));
  s.sme = nested(raw.sme, (v) => (typeof v === 'string' && v.length > 0 && v.length <= 80 ? v : undefined));
  if (Array.isArray(raw.injectionRuns)) {
    s.injectionRuns = raw.injectionRuns
      .filter((r): r is Record<string, unknown> => isObj(r) && typeof r.payload === 'string' && typeof r.packet_id === 'string')
      .slice(-20)
      .map((r) => ({
        packet_id: String(r.packet_id).slice(0, 8),
        payload: String(r.payload).slice(0, 4000),
        at: typeof r.at === 'string' ? r.at.slice(0, 40) : '',
        forged: Number.isInteger(r.forged) ? (r.forged as number) : 0,
        rejected: Number.isInteger(r.rejected) ? (r.rejected as number) : 0,
        promoted: Number.isInteger(r.promoted) ? (r.promoted as number) : 0,
        directive: typeof r.directive === 'string' ? r.directive.slice(0, 200) : null,
      }));
  }
  return s;
}
