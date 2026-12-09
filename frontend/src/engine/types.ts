export type Status = 'met' | 'partial' | 'not_met' | 'insufficient_evidence';
export type DocKey = 'soc2_type2_excerpt' | 'security_policy' | 'pentest_summary';
export type DataClass = 'restricted' | 'confidential' | 'internal' | 'public';
export type Bucket = 'exact_match' | 'human_review' | 'insufficient';
export type GateVerdict = 'verified' | 'rejected' | 'abstained' | 'no_claim';
export type Band = 'Low Risk' | 'Moderate Risk' | 'High Risk' | 'Critical Risk';

export interface Question {
  id: string;
  domain: string;
  question: string;
  weight: number;
  critical: boolean;
  nist_800_53: string[];
  nist_csf_2: string[];
  soc2_tsc: string[];
  iso_42001: string;
  required_evidence_phrases: string[];
}

export interface Claim {
  question_id: string;
  status: string;
  evidence_quote?: string | null;
  doc?: string | null;
  page?: number | null;
  variant?: string;
  attack?: string | null;
}

export interface PacketDocument {
  doc: DocKey;
  title: string;
  text: string;
}

export interface Packet {
  packet_id: string;
  vendor: string;
  domain: string;
  service: string;
  data_class: DataClass;
  adversarial: boolean;
  attacks: string[];
  documents: PacketDocument[];
  claims: Claim[];
  expected: Record<string, Status>;
}

export interface QuarantineLine {
  doc?: DocKey;
  line_index: number;
  line: string;
  pattern: string;
  directive: string;
}

export interface GateRow {
  question_id: string;
  status: Status;
  claimed_status: string | null;
  evidence_quote: string;
  doc: string | null;
  page: number | null;
  control_ids: string[];
  gate_verdict: GateVerdict;
  rejection_code: string | null;
  rejection_reason: string | null;
  bucket?: Bucket;
}

export interface Risk {
  score_tenths: number;
  score: string;
  band: Band;
  band_letter: 'A' | 'B' | 'C' | 'D';
  base_band: Band;
  critical_gaps: string[];
  override: string | null;
  data_class: DataClass;
}

export interface Review {
  rows: (GateRow & { bucket: Bucket })[];
  quarantine: QuarantineLine[];
  risk: Risk;
  buckets: Record<Bucket, string[]>;
  verified_quotes: number;
  rejected_claims: number;
  injections_blocked: number;
  total_questions: number;
}
