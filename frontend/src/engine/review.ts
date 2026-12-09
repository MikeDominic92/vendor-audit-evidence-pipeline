// Twin of backend/app/review.py: gate -> scorer -> 3-bucket triage.
import { INJECTION_CODES, runGate } from './gate.ts';
import { bucketFor, score } from './scorer.ts';
import type { Bucket, Question, Review } from './types.ts';

export function reviewPacket(questions: Question[], documents: Partial<Record<string, string>>, claims: unknown[], dataClass: string): Review {
  const gate = runGate(questions, documents, claims);
  const rows = gate.rows.map((r) => ({ ...r, bucket: bucketFor(r.status) }));
  const statuses: Record<string, string> = {};
  for (const r of rows) statuses[r.question_id] = r.status;
  const risk = score(questions, statuses, dataClass);
  const buckets: Record<Bucket, string[]> = { exact_match: [], human_review: [], insufficient: [] };
  for (const r of rows) buckets[r.bucket].push(r.question_id);
  return {
    rows,
    quarantine: gate.quarantine,
    risk,
    buckets,
    verified_quotes: rows.filter((r) => r.gate_verdict === 'verified').length,
    rejected_claims: rows.filter((r) => r.gate_verdict === 'rejected').length,
    injections_blocked: rows.filter((r) => r.rejection_code !== null && INJECTION_CODES.includes(r.rejection_code)).length,
    total_questions: questions.length,
  };
}
