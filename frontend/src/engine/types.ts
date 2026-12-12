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

export type IR8477Relation = 'equal' | 'subset_of' | 'superset_of' | 'intersects_with' | 'no_relationship';
export type LicenceRing = 'open' | 'conditional' | 'conditional-sa' | 'pointers';

export interface FrameworkEntry {
  id: string;
  short_name: string;
  title: string;
  family: string;
  jurisdiction: string;
  force: string;
  edition: string;
  licence_ring: LicenceRing;
  licence_note: string;
  source_url: string;
  baseline: boolean;
  domains: string[];
}

export interface CrosswalkMapping {
  edge_id: string;
  question_id: string;
  framework_id: string;
  control_ref: string;
  control_title: string;
  relation: IR8477Relation;
  rationale: 'semantic' | 'functional' | 'syntactic';
  reuse: 'High' | 'Partial' | 'Low' | 'Zero Reuse';
  note: string;
}

export interface EditionBinding {
  binding_id: string;
  program: string;
  source_framework: string;
  pinned_framework: string;
  conflicts_with: string[];
  effective_date: string;
  note: string;
}

export interface FrameworksCrosswalkData {
  frameworks: FrameworkEntry[];
  mappings: CrosswalkMapping[];
  edition_bindings: EditionBinding[];
}

export interface FrameworkReadiness extends Pick<FrameworkEntry, 'short_name' | 'title' | 'family' | 'jurisdiction' | 'licence_ring'> {
  framework_id: string;
  mapped_total: number;
  overlapping_count: number;
  zero_reuse_count: number;
  met: number;
  partial: number;
  not_met: number;
  insufficient: number;
  coverage_pct: string;
  coverage_tenths: number;
  relation_counts: Record<IR8477Relation, number>;
  binding_alerts: EditionBinding[];
  mapped_controls?: (Omit<CrosswalkMapping, 'framework_id'> & {
    status: Status;
    gate_verdict: GateVerdict | null;
    doc: string | null;
    page: number | null;
  })[];
}

export interface ComposedEdge {
  question_id: string;
  source_control: string;
  target_control: string;
  source_to_pivot: IR8477Relation;
  pivot_to_target: IR8477Relation;
  composed_relation: IR8477Relation | 'unknown';
  status: Status | null;
}

export interface ComposedCrosswalk {
  source_framework_id: string;
  target_framework_id: string;
  shared_question_ids: string[];
  pairs: ComposedEdge[];
  warnings: (EditionBinding & {
    code: 'R004_EDITION_SUBSTITUTION';
    requested_framework: string;
  })[];
}

export interface KnowledgeRuleClaims {
  sla_scope?: string;
  sla_hours?: number;
  program_scope?: string;
  edition_claim?: string;
  claims_soc2_covers_ai_annex?: string[];
}

export interface KnowledgeCard {
  card_id: string;
  title: string;
  owner: string;
  review_cadence_days: number;
  last_verified: string;
  next_review_due: string;
  verification_state: 'verified' | 'needs_review';
  domain: string;
  question_ids: string[];
  framework_ids: string[];
  tags: string[];
  rule_claims: KnowledgeRuleClaims;
  summary: string;
  verbatim_anchor: string;
}

export interface LintFinding {
  code: 'INJECTION_DIRECTIVE' | 'MISSING_OWNER' | 'UNGROUNDED_CITATION' | 'INVALID_CADENCE'
    | 'STALE_REVIEW_CADENCE' | 'EDITION_SUBSTITUTION_R004' | 'ZERO_REUSE_FALSE_EQUIVALENCE' | 'SLA_CONFLICT';
  severity: 'error' | 'warn';
  card_id: string;
  title: string;
  message: string;
  remediation: string;
}

export interface LintReport {
  as_of: string;
  total_cards: number;
  verified_clean_count: number;
  error_count: number;
  warning_count: number;
  findings: LintFinding[];
}

export interface AskIlmaResult {
  query: string;
  abstained: boolean;
  blocked_injection: boolean;
  directive: string | null;
  answer: string;
  matched_cards: (KnowledgeCard & { score: number })[];
  conflicts: LintFinding[];
  vendor_context: {
    packet_id: string | null;
    question_id: string;
    question: string | null;
    status: Status;
    gate_verdict: GateVerdict | null;
    doc: string | null;
    page: number | null;
  }[];
}
