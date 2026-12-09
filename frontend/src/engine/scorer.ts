// Twin of backend/app/scorer.py. Extraction never assigns risk.
import type { Band, Bucket, DataClass, Question, Risk, Status } from './types.ts';

const VALUE2: Record<Status, number> = { met: 2, partial: 1, not_met: 0, insufficient_evidence: 0 };
export const BANDS: Band[] = ['Low Risk', 'Moderate Risk', 'High Risk', 'Critical Risk'];
const LETTER: Record<Band, Risk['band_letter']> = { 'Low Risk': 'A', 'Moderate Risk': 'B', 'High Risk': 'C', 'Critical Risk': 'D' };
export const THRESHOLDS: Record<DataClass, [number, number, number]> = {
  restricted: [900, 780, 600],
  confidential: [850, 700, 500],
  internal: [800, 650, 450],
  public: [750, 600, 400],
};

export function criticalFloor(gaps: number): number {
  if (gaps >= 4) return 3;
  if (gaps >= 2) return 2;
  if (gaps === 1) return 1;
  return 0;
}

export function score(questions: Question[], statuses: Record<string, string>, dataClass: string): Risk {
  let points2 = 0;
  let max2 = 0;
  const gaps: string[] = [];
  for (const q of questions) {
    let s = statuses[q.id] ?? 'insufficient_evidence';
    if (!Object.prototype.hasOwnProperty.call(VALUE2, s)) s = 'insufficient_evidence';
    points2 += q.weight * VALUE2[s as Status];
    max2 += q.weight * 2;
    if (q.critical && (s === 'not_met' || s === 'insufficient_evidence')) gaps.push(q.id);
  }
  const tenths = max2 ? Math.floor((points2 * 2000 + max2) / (2 * max2)) : 0;
  const cls: DataClass = Object.prototype.hasOwnProperty.call(THRESHOLDS, dataClass) ? (dataClass as DataClass) : 'restricted';
  const [low, moderate, high] = THRESHOLDS[cls];
  const base = tenths >= low ? 0 : tenths >= moderate ? 1 : tenths >= high ? 2 : 3;
  const floor = criticalFloor(gaps.length);
  const idx = Math.max(base, floor);
  const band = BANDS[idx];
  const override = idx !== base
    ? `${gaps.length} critical control${gaps.length !== 1 ? 's' : ''} without verified evidence: band floor ${BANDS[floor]}`
    : null;
  return {
    score_tenths: tenths,
    score: `${Math.floor(tenths / 10)}.${tenths % 10}`,
    band,
    band_letter: LETTER[band],
    base_band: BANDS[base],
    critical_gaps: gaps,
    override,
    data_class: cls,
  };
}

export function bucketFor(status: Status): Bucket {
  if (status === 'met') return 'exact_match';
  if (status === 'partial' || status === 'not_met') return 'human_review';
  return 'insufficient';
}
