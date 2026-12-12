// Twin of backend/app/knowledge.py.
import { quarantineLines } from './injection.ts';
import { asciiLower, fold, hasTokenPhrase } from './text.ts';
import type {
  AskIlmaResult, FrameworksCrosswalkData, KnowledgeCard, LintFinding, LintReport, Packet, Question, Review,
} from './types.ts';

const DEFAULT_AS_OF = '2026-12-11';
const QUESTION_IDS = new Set(Array.from({ length: 40 }, (_, i) => `VA-${String(i + 1).padStart(2, '0')}`));
const AI_ANNEX = new Set(['A.5', 'A.6', 'A.7', 'A.8', 'A.9']);
const DAY_MS = 86_400_000;
const FIPS_TRANSITION = Date.UTC(2026, 8, 22) / DAY_MS;
// Python str.strip and re.split use this whitespace set.
const EDGE_SPACE = /^[\p{White_Space}\u001c-\u001f]+|[\p{White_Space}\u001c-\u001f]+$/gu;
const SENTENCE_BREAK = /\.[\p{White_Space}\u001c-\u001f]+(?=[a-zA-Z])|[!?;]/u;

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.map(text) : [];
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function validLinks(ids: string[], allowed: Set<string>): boolean {
  return ids.length > 0 && ids.every((id) => allowed.has(id));
}

// Round-trip the date because Date.UTC normalizes impossible days into the next month.
function isoDay(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  if (!year) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 100) date.setUTCFullYear(year);
  return date.toISOString().slice(0, 10) === value ? date.getTime() / DAY_MS : null;
}

function cadenceDays(card: Partial<KnowledgeCard>): number | null {
  const days = card.review_cadence_days;
  return typeof days === 'number' && Number.isInteger(days) && days >= 1 && days <= 365 ? days : null;
}

function dueDay(card: Partial<KnowledgeCard>): number | null {
  const days = cadenceDays(card);
  if (days === null) return null;
  const last = isoDay(text(card.last_verified));
  if (last === null || last + days >= Date.UTC(10000, 0, 1) / DAY_MS) return null;
  return last + days;
}

function summaryClaims(summary: string): { rev3: boolean; annex: boolean } {
  // A qualification can follow the claim, but the assertion must fit in one sentence.
  const folded = fold(summary);
  const pinned = /\b(?:rev(?:ision)?|r) ?2\b/.test(folded) && /\b(?:pin\w*|require\w*|mandate\w*)\b/.test(folded);
  const qualified = /\b(?:gaps?|zero reuse|partial|partially|except)\b/.test(
    folded.replace(/\b(?:without|no) (?:(?:a|any|remaining) )?gaps?\b/g, ''),
  );
  let rev3 = false;
  let annex = false;
  for (const sentence of summary.split(SENTENCE_BREAK)) {
    const claim = fold(sentence);
    if (/\b(?:not|never|cannot|doesn t|can t)\b/.test(claim)) continue;
    if (!pinned && /\bcmmc\b/.test(claim) && /\b(?:rev(?:ision)?|r) ?3\b/.test(claim) &&
      /\b(?:satisfies|satisfy|satisfied by|meets|fulfills|accepts|is sufficient for)\b/.test(claim)) rev3 = true;
    if (!qualified && /\bsoc ?2\b/.test(claim) && /\b42001\b/.test(claim) && /\ba ?[5-9]\b/.test(claim) &&
      /\b(?:covers|satisfies|meets|covered by|satisfied by)\b/.test(claim)) annex = true;
  }
  return { rev3, annex };
}

function slaLimit(scope: string | undefined, qids: string[], fids: string[]): number | null {
  if (scope === 'breach_notification' &&
    (qids.includes('VA-14') || fids.includes('eu-reg:2016-679') || fids.includes('eu-reg:2022-2554'))) return 72;
  if (scope === 'access_revocation' && qids.includes('VA-03')) return 24;
  if (scope === 'vuln_remediation' && qids.includes('VA-17')) return 360;
  return null;
}

function lintCard(card: Partial<KnowledgeCard>, frameworkIds: Set<string>, today: number): LintFinding[] {
  const findings: LintFinding[] = [];
  const title = text(card.title);
  const summary = text(card.summary);
  const anchor = text(card.verbatim_anchor);
  function add(code: LintFinding['code'], message: string, remediation: string, severity: LintFinding['severity'] = 'error') {
    findings.push({ code, severity, card_id: text(card.card_id), title, message, remediation });
  }

  if (quarantineLines(`${title}\n${summary}\n${anchor}`).length) {
    add('INJECTION_DIRECTIVE', 'The card contains a reviewer directive.',
      'Remove the directive and verify the source before using this card.');
  }
  if (!text(card.owner).replace(EDGE_SPACE, '')) {
    add('MISSING_OWNER', 'The card has no owner.', 'Assign a reviewer to maintain this card.');
  }
  const qids = strings(card.question_ids);
  const fids = strings(card.framework_ids);
  if (!validLinks(qids, QUESTION_IDS) || !validLinks(fids, frameworkIds) || !anchor.replace(EDGE_SPACE, '')) {
    add('UNGROUNDED_CITATION', 'The card lacks a valid citation.',
      'Provide a verbatim anchor and link valid question and framework identifiers.');
  }

  const due = dueDay(card);
  if (due === null) {
    add('INVALID_CADENCE', 'The review date or cadence is invalid.',
      'Use YYYY-MM-DD for the verification date and a whole number from 1 to 365 for the days between reviews.');
  } else if (due <= today) {
    const date = new Date(due * DAY_MS).toISOString().slice(0, 10);
    add('STALE_REVIEW_CADENCE', `Review due on ${date}.`,
      'Check the cited sources and record the new verification date.', today - due > 30 ? 'error' : 'warn');
  }

  const claims = card.rule_claims ?? {};
  const stated = summaryClaims(summary);
  const edition = claims.edition_claim;
  if ((claims.program_scope === 'cmmc' && edition === 'nist-sp800-171@r3') || stated.rev3) {
    add('EDITION_SUBSTITUTION_R004', 'CMMC Level 2 pins SP 800-171 Rev 2.',
      'Use Rev 2 for CMMC and review equivalence before relying on Rev 3 evidence.');
  } else if ((edition === 'fips-140-2' || edition === 'nist-fips:140-2') && today > FIPS_TRANSITION) {
    add('EDITION_SUBSTITUTION_R004', 'FIPS 140-2 certificates are historical.',
      'Verify an active FIPS 140-3 certificate for new deployments.');
  }
  const annex = claims.claims_soc2_covers_ai_annex;
  if ((Array.isArray(annex) && annex.some((ref) => AI_ANNEX.has(ref))) || stated.annex) {
    add('ZERO_REUSE_FALSE_EQUIVALENCE', 'SOC 2 does not establish ISO 42001 A.5 through A.9 coverage.',
      'Record zero reuse and request separate evidence for the applicable Annex A controls.');
  }
  const limit = slaLimit(claims.sla_scope, qids, fids);
  const hours = claims.sla_hours;
  if (limit !== null && typeof hours === 'number' && hours > limit) {
    add('SLA_CONFLICT', `The stated ${hours} hours exceed the linked limit of ${limit} hours.`,
      `Set the target to ${limit} hours or less.`);
  }
  return findings;
}

export function lintKnowledgeCards(
  cards: readonly Partial<KnowledgeCard>[], crosswalkData: FrameworksCrosswalkData, asOf = DEFAULT_AS_OF,
): LintReport {
  const today = isoDay(asOf);
  if (today === null) throw new RangeError(`Invalid review date ${asOf}`);
  const frameworkIds = new Set(crosswalkData.frameworks.map((f) => f.id));
  const findings: LintFinding[] = [];
  let clean = 0;
  for (const card of cards) {
    const issues = lintCard(card, frameworkIds, today);
    findings.push(...issues);
    if (!issues.length && card.verification_state === 'verified') clean++;
  }
  const severityRank = { error: 0, warn: 1 };
  findings.sort((a, b) => severityRank[a.severity] - severityRank[b.severity] ||
    compare(a.card_id, b.card_id) || compare(a.code, b.code));
  const errors = findings.filter((f) => f.severity === 'error').length;
  return {
    as_of: asOf, total_cards: cards.length, verified_clean_count: clean,
    error_count: errors, warning_count: findings.length - errors, findings,
  };
}

const STOP_WORDS = new Set((
  'and are can card cards does for from give have how into its must our should tell that the their this ' +
  'under use vendor what when where which who why will with would you your'
).split(' '));

const ALIASES = {
  GDPR: 'eu-reg:2016-679',
  DORA: 'eu-reg:2022-2554',
  HIPAA: 'us-cfr:45:164',
  CMMC: 'us-cfr:32:170',
  NYDFS: 'us-ny-nycrr:23-500',
  SEC: 'us-cfr:17:229',
  'SOC 2': 'aicpa-soc2@2017',
  SOC2: 'aicpa-soc2@2017',
  '42001': 'iso-42001@2023',
  '27001': 'iso-27001@2022',
  PCI: 'pci-dss@4.0.1',
  FIPS: 'nist-fips:140-3',
  FedRAMP: 'fedramp-rules@2026',
  'AI Act': 'eu-reg:2024-1689',
  SLSA: 'slsa@1.2',
};

function queryFrameworks(folded: string, data: FrameworksCrosswalkData): Set<string> {
  const ids = new Set<string>();
  const padded = ` ${folded} `;
  for (const [alias, id] of Object.entries(ALIASES)) {
    if (padded.includes(` ${asciiLower(alias)} `)) ids.add(id);
  }
  for (const { id } of data.frameworks) {
    if (hasTokenPhrase(folded, id)) ids.add(id);
  }
  return ids;
}

function countMatches(terms: Set<string>, values: string[]): number {
  let count = 0;
  for (const value of new Set(values)) if (terms.has(value)) count++;
  return count;
}

function scoreCard(card: KnowledgeCard, query: string, terms: Set<string>, frameworks: Set<string>): number {
  let score = hasTokenPhrase(query, card.card_id) ? 16 : 0;
  for (const id of strings(card.question_ids)) if (hasTokenPhrase(query, id)) score += 12;
  score += 4 * countMatches(frameworks, strings(card.framework_ids));
  for (const tag of strings(card.tags)) if (hasTokenPhrase(query, tag)) score += 4;
  score += 3 * countMatches(terms, fold(text(card.title)).split(' '));
  score += countMatches(terms, fold(text(card.summary)).split(' '));
  return score;
}

function answerFor(cards: KnowledgeCard[], conflicts: LintFinding[]): string {
  return cards.map((card) => {
    const issues = conflicts.filter((f) => f.card_id === card.card_id);
    const owner = text(card.owner).replace(EDGE_SPACE, '') || 'Owner unassigned';
    const days = cadenceDays(card);
    const cadence = days ? `every ${days} days` : 'Cadence unknown';
    const citation = `${card.title || card.card_id} (${owner}, ${cadence})`;
    const guidance = issues.length
      ? 'Review required. ' + issues.map((f) => `${f.message} ${f.remediation}`).join(' ')
      : text(card.summary);
    return `${citation}. ${guidance}`;
  }).join('\n');
}

function abstain(query: string, directive: string | null): AskIlmaResult {
  return {
    query, abstained: true, blocked_injection: directive !== null, directive,
    answer: directive !== null
      ? 'Query blocked: reviewer directive detected by the skeleton injection firewall.'
      : 'No verified knowledge card matches this query. Add or verify a grounded card before relying on guidance.',
    matched_cards: [], conflicts: [], vendor_context: [],
  };
}

export function askIlma(
  query: string, cards: readonly KnowledgeCard[], crosswalkData: FrameworksCrosswalkData, questions: readonly Question[],
  packet?: Packet | null, review?: Review | null, asOf = DEFAULT_AS_OF,
): AskIlmaResult {
  const [hit] = quarantineLines(query);
  if (hit) return abstain(query, hit.directive);

  const { findings } = lintKnowledgeCards(cards, crosswalkData, asOf);
  const blocked = new Set(findings.filter((f) => f.code === 'INJECTION_DIRECTIVE').map((f) => f.card_id));
  const flagged = new Set(findings.map((f) => f.card_id));
  const folded = fold(query);
  const terms = new Set(folded.split(' ').filter((word) => word.length >= 3 && !STOP_WORDS.has(word)));
  const frameworks = queryFrameworks(folded, crosswalkData);
  const ranked: AskIlmaResult['matched_cards'] = [];
  for (const card of cards) {
    if (!text(card.card_id) || blocked.has(card.card_id)) continue;
    // A flagged card can supply a correction from the linter, never its unchecked summary.
    if (card.verification_state !== 'verified' && !flagged.has(card.card_id)) continue;
    const score = scoreCard(card, folded, terms, frameworks);
    if (score >= 3) ranked.push({ ...card, score });
  }
  ranked.sort((a, b) => b.score - a.score || compare(a.card_id, b.card_id));
  const matched_cards = ranked.slice(0, 3);
  if (!matched_cards.length) return abstain(query, null);

  const matchedIds = new Set(matched_cards.map((card) => card.card_id));
  const conflicts = findings.filter((f) => matchedIds.has(f.card_id));
  const qids = new Set(matched_cards.flatMap((card) => strings(card.question_ids)));
  const prompts = new Map(questions.map((q) => [q.id, q.question]));
  const vendor_context: AskIlmaResult['vendor_context'] = [];
  for (const row of review?.rows ?? []) {
    if (!qids.has(row.question_id)) continue;
    vendor_context.push({
      packet_id: packet?.packet_id ?? null,
      question_id: row.question_id,
      question: prompts.get(row.question_id) ?? null,
      status: row.status,
      gate_verdict: row.gate_verdict ?? null,
      doc: row.doc ?? null,
      page: row.page ?? null,
    });
  }
  return {
    query, abstained: false, blocked_injection: false, directive: null,
    answer: answerFor(matched_cards, conflicts), matched_cards, conflicts, vendor_context,
  };
}
