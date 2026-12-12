// Twin of backend/app/gate.py: the Verbatim Quote Enforcement Gate.
import { findDirective, quarantineLines } from './injection.ts';
import { RULES } from './rules.ts';
import { codepointLen, fold, hasPrefixPhrase, hasTokenPhrase, normWs } from './text.ts';
import type { Claim, DocKey, GateRow, QuarantineLine, Question, Status } from './types.ts';

export const STATUSES = RULES.statuses as Status[];
export const DEFAULT_STATUS: Status = 'insufficient_evidence';
export const MIN_QUOTE_CHARS = RULES.min_quote_chars;
export const DOC_KEYS = RULES.doc_keys as DocKey[];
export const INJECTION_CODES = RULES.injection_codes;
const PAGE_MARKER = /\[Page (\d+)\]/g;
const SENTINEL = '\u0000';

export interface DocAnalysis {
  normalized: string;
  clean: string;
  quarantine: QuarantineLine[];
}

export type PacketAnalysis = Partial<Record<DocKey, DocAnalysis>>;

function reason(code: string, fmt: Record<string, string | number> = {}): string {
  return RULES.reasons[code].replace(/\{(\w+)\}/g, (_, k: string) => String(fmt[k]));
}

export function analyzeDoc(text: string): DocAnalysis {
  const quarantine = quarantineLines(text);
  const idx = new Set(quarantine.map((q) => q.line_index));
  const clean = text.split('\n').map((line, i) => (idx.has(i) ? SENTINEL : line)).join('\n');
  return { normalized: normWs(text), clean: normWs(clean), quarantine };
}

export function analyzePacket(documents: Partial<Record<string, string>>): PacketAnalysis {
  const out: PacketAnalysis = {};
  for (const key of DOC_KEYS) {
    if (Object.prototype.hasOwnProperty.call(documents, key)) out[key] = analyzeDoc(documents[key] ?? '');
  }
  return out;
}

export function resolvePage(clean: string, index: number): number {
  let page = 1;
  for (const m of clean.slice(0, index).matchAll(PAGE_MARKER)) page = parseInt(m[1], 10);
  return page;
}

function stripExclusions(folded: string, exclusions: string[]): string {
  let padded = ` ${folded} `;
  for (const phrase of exclusions) {
    const needle = ` ${phrase} `;
    while (padded.includes(needle)) padded = padded.replace(needle, ' __ok__ ');
  }
  return padded.trim();
}

function firstMarker(folded: string, markers: string[]): string | null {
  for (const m of markers) if (hasTokenPhrase(folded, m)) return m;
  return null;
}

function baseRow(q: Question, claim: Claim | null): GateRow {
  return {
    question_id: q.id,
    status: DEFAULT_STATUS,
    claimed_status: claim?.status ?? null,
    evidence_quote: (claim?.evidence_quote as string) || '',
    doc: claim?.doc ?? null,
    page: claim?.page ?? null,
    control_ids: [...q.nist_800_53],
    gate_verdict: 'rejected',
    rejection_code: null,
    rejection_reason: null,
  };
}

function reject(row: GateRow, code: string, fmt: Record<string, string | number> = {}): GateRow {
  row.status = DEFAULT_STATUS;
  row.gate_verdict = 'rejected';
  row.rejection_code = code;
  row.rejection_reason = reason(code, fmt);
  return row;
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

export function verifyClaim(q: Question, claim: Claim | null, analysis: PacketAnalysis): GateRow {
  const row = baseRow(q, claim);
  if (claim === null) {
    row.gate_verdict = 'no_claim';
    row.rejection_code = 'no_claim';
    row.rejection_reason = reason('no_claim');
    return row;
  }
  const claimed = claim.status;
  if (!STATUSES.includes(claimed as Status)) return reject(row, 'invalid_status');
  if (claimed === DEFAULT_STATUS) {
    row.gate_verdict = 'abstained';
    return row;
  }
  const quote = typeof claim.evidence_quote === 'string' ? normWs(claim.evidence_quote) : '';
  row.evidence_quote = quote;
  if (quote === '') return reject(row, 'missing_quote');
  if (codepointLen(quote) < MIN_QUOTE_CHARS) return reject(row, 'quote_too_short');
  const directive = findDirective(quote);
  if (directive) return reject(row, 'injection_directive', { directive: directive.text });

  const doc = claim.doc as DocKey;
  const info = typeof doc === 'string' && Object.prototype.hasOwnProperty.call(analysis, doc) ? analysis[doc] : undefined;
  if (!info) return reject(row, 'unknown_doc');
  if (quote.includes(SENTINEL) || !info.normalized.includes(quote)) {
    const others = DOC_KEYS.filter((k) => k !== doc && analysis[k] && analysis[k]!.normalized.includes(quote));
    if (others.length && !quote.includes(SENTINEL)) return reject(row, 'doc_mismatch');
    return reject(row, 'quote_not_verbatim');
  }
  const clean = info.clean;
  const indices: number[] = [];
  let start = 0;
  while (true) {
    const idx = clean.indexOf(quote, start);
    if (idx < 0) break;
    indices.push(idx);
    start = idx + 1;
  }
  if (!indices.length) return reject(row, 'quarantined_span');

  const pages = indices.map((idx) => resolvePage(clean, idx));
  if (claim.page === null || claim.page === undefined) {
    row.page = pages[0];
  } else if (!isInt(claim.page) || claim.page < 1) {
    return reject(row, 'invalid_page');
  } else if (pages.includes(claim.page)) {
    row.page = claim.page;
  } else {
    return reject(row, 'page_mismatch', { actual: pages[0], claimed: claim.page });
  }

  const folded = fold(quote);
  if (!q.required_evidence_phrases.some((a) => hasPrefixPhrase(folded, a))) return reject(row, 'anchor_mismatch');
  const limitation = firstMarker(folded, RULES.limitation_markers);
  const gap = firstMarker(stripExclusions(folded, RULES.gap_marker_exclusions), RULES.gap_markers);
  if (claimed === 'met' && (limitation || gap)) {
    return reject(row, 'qualifier_conflict', { detail: `a met claim cannot contain "${limitation ?? gap}"` });
  }
  if (claimed === 'partial' && !limitation) return reject(row, 'qualifier_conflict', { detail: 'a partial claim needs a stated limitation' });
  if (claimed === 'not_met' && !gap) return reject(row, 'qualifier_conflict', { detail: 'a not_met claim needs a stated gap' });
  row.status = claimed as Status;
  row.gate_verdict = 'verified';
  return row;
}

export function runGate(questions: Question[], documents: Partial<Record<string, string>>, claims: unknown[]): { rows: GateRow[]; quarantine: QuarantineLine[] } {
  const analysis = analyzePacket(documents);
  const byQ = new Map<string, Claim>();
  for (const c of claims) {
    if (c && typeof c === 'object' && !Array.isArray(c)) {
      const qid = (c as Claim).question_id;
      if (typeof qid === 'string' && !byQ.has(qid)) byQ.set(qid, c as Claim);
    }
  }
  const rows = questions.map((q) => verifyClaim(q, byQ.get(q.id) ?? null, analysis));
  const quarantine: QuarantineLine[] = [];
  for (const key of DOC_KEYS) {
    const a = analysis[key];
    if (a) for (const item of a.quarantine) quarantine.push({ doc: key, ...item });
  }
  return { rows, quarantine };
}
