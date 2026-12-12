import rules from '../data/gate_rules.json' with { type: 'json' };

export interface GateRules {
  min_quote_chars: number;
  doc_keys: string[];
  statuses: string[];
  limitation_markers: string[];
  gap_markers: string[];
  gap_marker_exclusions: string[];
  directive_patterns: [string, string][];
  confusables: Record<string, string>;
  zero_width: string[];
  reasons: Record<string, string>;
  injection_codes: string[];
}

export const RULES = rules as unknown as GateRules;
