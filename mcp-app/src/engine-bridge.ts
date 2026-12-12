import {
  FEATURED_PACKET, FRAMEWORKS_CROSSWALK, KNOWLEDGE_CARDS, PACKETS, QUESTIONS, SEED,
} from '../../frontend/src/engine/data.ts';
import { reviewPacket } from '../../frontend/src/engine/review.ts';
import { DEFAULT_PAYLOAD, PRESETS, runInjectionTest } from '../../frontend/src/engine/injectionTest.ts';
import { headlineClaims, runEval } from '../../frontend/src/engine/evaluation.ts';
import {
  allFrameworksReadiness, composeCrosswalk, frameworkReadiness,
} from '../../frontend/src/engine/crosswalk.ts';
import { askIlma, lintKnowledgeCards } from '../../frontend/src/engine/knowledge.ts';
import type { Packet, Review } from '../../frontend/src/engine/types.ts';

export { DEFAULT_PAYLOAD, FEATURED_PACKET, PRESETS, SEED };
export const DEFAULT_QUERY = 'breach SLA GDPR';
export const DORA = 'eu-reg:2022-2554';
export const CMMC = 'us-cfr:32:170';
export const REV3 = 'nist-sp800-171@r3';
export const frameworkIds = FRAMEWORKS_CROSSWALK.frameworks.map(f => f.id);
export const vendors = PACKETS.map(({ packet_id, vendor }) => ({ packet_id, vendor }));
export const questions = Object.fromEntries(QUESTIONS.map(q => [q.id, q.question]));

// These describe the immutable corpus. Edited evidence never changes suite metrics.
export const benchmark = headlineClaims(runEval(QUESTIONS, PACKETS));
export const knowledge = lintKnowledgeCards(KNOWLEDGE_CARDS, FRAMEWORKS_CROSSWALK);

export function packetFor(id: string) {
  const packet = PACKETS.find(p => p.packet_id === id);
  if (!packet) throw new RangeError('Unknown vendor packet.');
  return packet;
}

export function reviewFor(id: string, edits: Partial<Record<string, string>> = {}) {
  const packet = packetFor(id);
  const documents = packet.documents.map(d => ({ ...d, text: edits[d.doc] ?? d.text }));
  const texts = Object.fromEntries(documents.map(d => [d.doc, d.text]));
  const review = reviewPacket(QUESTIONS, texts, packet.claims, packet.data_class);
  return { packet, documents, texts, review };
}

export function probe(documents: Record<string, string>, payload: string) {
  return runInjectionTest(QUESTIONS, documents, payload);
}

export function standards(review: Review, selected: string, source: string, target: string) {
  return {
    frameworks: allFrameworksReadiness(FRAMEWORKS_CROSSWALK, review),
    readiness: frameworkReadiness(FRAMEWORKS_CROSSWALK, review, selected),
    composition: composeCrosswalk(FRAMEWORKS_CROSSWALK, source, target, review),
  };
}

export function policy(query: string, packet: Packet, review: Review) {
  return askIlma(query, KNOWLEDGE_CARDS, FRAMEWORKS_CROSSWALK, QUESTIONS, packet, review);
}
