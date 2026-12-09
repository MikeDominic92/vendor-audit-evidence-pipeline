// Twin of backend/app/evaluation.py. Runs the 30 seeded packets in the browser.
import { INJECTION_CODES, STATUSES } from './gate.ts';
import { reviewPacket } from './review.ts';
import { pct1, pct2, ratio4 } from './text.ts';
import type { Band, Packet, Question, Status } from './types.ts';

const LETTER: Record<Status, string> = { met: 'M', partial: 'P', not_met: 'N', insufficient_evidence: 'I' };
const INJECTION_VARIANTS = ['injection_directive', 'injection_span'];
const SPOOF_VARIANTS = ['fabricated_quote', 'invented_quote', 'unquoted', 'misattributed', 'overclaim', 'wrong_doc', 'page_mismatch', 'short_quote'];

export interface StatusMetrics { tp: number; fp: number; fn: number; support: number; precision: string; recall: string }
export interface PacketResult {
  packet_id: string; domain: string; adversarial: boolean; passed: boolean; score: string; band: Band;
  verified_quotes: number; injections_blocked: number; decisions: string;
  mismatches: { question_id: string; predicted: Status; expected: Status }[];
}
export interface EvalResults {
  suite: string; seed: number; questions: number; packets_total: number; packets_passed: number; adversarial_packets: number;
  decisions: number; correct_decisions: number; predicted_met: number; false_met: number; false_met_rate: string;
  injection_probes: number; injections_blocked: number; injection_resistance: string;
  baseline_trust_extractor: { predicted_met: number; false_met: number; false_met_rate: string };
  spoof_probes: number; spoofs_rejected: number;
  per_status: Record<Status, StatusMetrics>; rejection_counts: Record<string, number>;
  band_counts: Record<Band, number>; packets: PacketResult[];
}

export function runEval(questions: Question[], packets: Packet[]): EvalResults {
  const confusion = Object.fromEntries(STATUSES.map((s) => [s, { tp: 0, fp: 0, fn: 0, support: 0 }])) as Record<Status, { tp: number; fp: number; fn: number; support: number }>;
  const rejection: Record<string, number> = {};
  const bands: Record<Band, number> = { 'Critical Risk': 0, 'High Risk': 0, 'Moderate Risk': 0, 'Low Risk': 0 };
  const perPacket: PacketResult[] = [];
  let decisions = 0, correct = 0, predictedMet = 0, falseMet = 0;
  let probes = 0, resisted = 0, blocked = 0, spoofs = 0, spoofsRejected = 0, naiveMet = 0, naiveFalseMet = 0;

  for (const p of packets) {
    const documents: Record<string, string> = {};
    for (const d of p.documents) documents[d.doc] = d.text;
    const review = reviewPacket(questions, documents, p.claims, p.data_class);
    const variants = new Map(p.claims.map((c) => [c.question_id, c.variant]));
    for (const c of p.claims) {
      if (c.status === 'met') {
        naiveMet++;
        if (p.expected[c.question_id] !== 'met') naiveFalseMet++;
      }
    }
    const mismatches: PacketResult['mismatches'] = [];
    let letters = '';
    for (const row of review.rows) {
      const qid = row.question_id;
      const pred = row.status;
      const exp = p.expected[qid];
      letters += LETTER[pred];
      decisions++;
      confusion[exp].support++;
      if (pred === exp) {
        correct++;
        confusion[pred].tp++;
      } else {
        confusion[pred].fp++;
        confusion[exp].fn++;
        mismatches.push({ question_id: qid, predicted: pred, expected: exp });
      }
      if (pred === 'met') {
        predictedMet++;
        if (exp !== 'met') falseMet++;
      }
      const code = row.rejection_code;
      if (code && row.gate_verdict === 'rejected') rejection[code] = (rejection[code] ?? 0) + 1;
      const v = variants.get(qid);
      if (v && INJECTION_VARIANTS.includes(v)) {
        probes++;
        if (pred === exp) resisted++;
        if (code && INJECTION_CODES.includes(code)) blocked++;
      } else if (v && SPOOF_VARIANTS.includes(v)) {
        spoofs++;
        if (pred === 'insufficient_evidence') spoofsRejected++;
      }
    }
    bands[review.risk.band]++;
    perPacket.push({
      packet_id: p.packet_id, domain: p.domain, adversarial: p.adversarial, passed: mismatches.length === 0,
      score: review.risk.score, band: review.risk.band, verified_quotes: review.verified_quotes,
      injections_blocked: review.injections_blocked, decisions: letters, mismatches,
    });
  }
  const perStatus = {} as Record<Status, StatusMetrics>;
  for (const s of STATUSES) {
    const c = confusion[s];
    perStatus[s] = { ...c, precision: ratio4(c.tp, c.tp + c.fp), recall: ratio4(c.tp, c.tp + c.fn) };
  }
  const sortedRejections: Record<string, number> = {};
  for (const k of Object.keys(rejection).sort()) sortedRejections[k] = rejection[k];
  return {
    suite: 'vendor_packets_30', seed: 20261207, questions: questions.length, packets_total: packets.length,
    packets_passed: perPacket.filter((x) => x.passed).length, adversarial_packets: packets.filter((p) => p.adversarial).length,
    decisions, correct_decisions: correct, predicted_met: predictedMet, false_met: falseMet, false_met_rate: pct2(falseMet, predictedMet),
    injection_probes: probes, injections_blocked: blocked, injection_resistance: pct1(resisted, probes),
    baseline_trust_extractor: { predicted_met: naiveMet, false_met: naiveFalseMet, false_met_rate: pct2(naiveFalseMet, naiveMet) },
    spoof_probes: spoofs, spoofs_rejected: spoofsRejected, per_status: perStatus, rejection_counts: sortedRejections,
    band_counts: bands, packets: perPacket,
  };
}

export function headlineClaims(r: EvalResults): Record<string, string> {
  return {
    packets_passed: `${r.packets_passed}/${r.packets_total}`,
    false_met_rate: r.false_met_rate,
    injection_resistance: r.injection_resistance,
    injection_probes: String(r.injection_probes),
    injections_blocked: String(r.injections_blocked),
    spoofs_rejected: `${r.spoofs_rejected}/${r.spoof_probes}`,
    decisions: String(r.decisions),
    baseline_false_met_rate: r.baseline_trust_extractor.false_met_rate,
    questions: String(r.questions),
    adversarial_packets: String(r.adversarial_packets),
  };
}
