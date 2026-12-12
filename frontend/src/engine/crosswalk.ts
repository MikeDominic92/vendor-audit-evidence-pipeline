// Twin of backend/app/crosswalk_engine.py.
import { DEFAULT_STATUS } from './gate.ts';
import { pct1 } from './text.ts';
import type {
  ComposedCrosswalk, ComposedEdge, CrosswalkMapping, EditionBinding, FrameworkEntry, FrameworkReadiness,
  FrameworksCrosswalkData, GateRow, IR8477Relation, Review,
} from './types.ts';

export const IR8477_RELATIONS: readonly IR8477Relation[] = [
  'equal', 'subset_of', 'superset_of', 'intersects_with', 'no_relationship',
];

export const IR8477_INVERSE: Readonly<Record<IR8477Relation, IR8477Relation>> = {
  equal: 'equal',
  subset_of: 'superset_of',
  superset_of: 'subset_of',
  intersects_with: 'intersects_with',
  no_relationship: 'no_relationship',
};

type ComposedRelation = ComposedEdge['composed_relation'];

export function composeRelation(r1: ComposedRelation, r2: ComposedRelation): ComposedRelation {
  for (const relation of [r1, r2]) {
    if (relation !== 'unknown' && !IR8477_RELATIONS.includes(relation)) {
      throw new RangeError(`Unknown IR 8477 relation ${relation}`);
    }
  }
  if (r1 === 'equal') return r2;
  if (r2 === 'equal') return r1;
  if (r1 === 'subset_of' && (r2 === 'subset_of' || r2 === 'no_relationship')) return r2;
  if (r2 === 'superset_of' && (r1 === 'superset_of' || r1 === 'no_relationship')) return r1;
  // A shared pivot alone does not prove that the two controls overlap.
  return 'unknown';
}

function framework(data: FrameworksCrosswalkData, id: string): FrameworkEntry {
  const entry = data.frameworks.find((f) => f.id === id);
  if (!entry) throw new RangeError(`Unknown framework ${id}`);
  return entry;
}

function groupMappings(mappings: CrosswalkMapping[], key: 'framework_id' | 'question_id'): Map<string, CrosswalkMapping[]> {
  const groups = new Map<string, CrosswalkMapping[]>();
  for (const edge of mappings) {
    const group = groups.get(edge[key]);
    if (group) group.push(edge);
    else groups.set(edge[key], [edge]);
  }
  return groups;
}

function mappedControls(mappings: CrosswalkMapping[], rows: Map<string, GateRow>) {
  return mappings.map(({ framework_id: _, ...edge }) => {
    const row = rows.get(edge.question_id);
    return {
      ...edge,
      status: row?.status ?? DEFAULT_STATUS,
      gate_verdict: row?.gate_verdict ?? null,
      doc: row?.doc ?? null,
      page: row?.page ?? null,
    };
  });
}

function summarize(
  entry: FrameworkEntry, mappings: CrosswalkMapping[], rows: Map<string, GateRow>, bindings: EditionBinding[],
): FrameworkReadiness {
  const { id: frameworkId, short_name, title, family, jurisdiction, licence_ring } = entry;
  const relation_counts: Record<IR8477Relation, number> = {
    equal: 0, subset_of: 0, superset_of: 0, intersects_with: 0, no_relationship: 0,
  };
  for (const edge of mappings) relation_counts[edge.relation]++;
  const overlapping = mappings.filter((edge) => edge.relation !== 'no_relationship');
  const counts = { met: 0, partial: 0, not_met: 0, insufficient: 0 };
  for (const edge of overlapping) {
    const status = rows.get(edge.question_id)?.status ?? DEFAULT_STATUS;
    counts[status === 'insufficient_evidence' ? 'insufficient' : status]++;
  }
  const { met, partial, not_met, insufficient } = counts;
  const points2 = met * 2 + partial;
  const max2 = overlapping.length * 2;
  const coverage_pct = pct1(points2, max2);
  const coverage_tenths = max2 > 0 ? Math.floor((points2 * 2000 + max2) / (2 * max2)) : 0;
  const binding_alerts = bindings.filter((binding) =>
    binding.source_framework === frameworkId || binding.pinned_framework === frameworkId ||
    binding.conflicts_with.includes(frameworkId),
  );
  return {
    framework_id: frameworkId, short_name, title, family, jurisdiction, licence_ring,
    mapped_total: mappings.length, overlapping_count: overlapping.length,
    zero_reuse_count: relation_counts.no_relationship, met, partial, not_met, insufficient,
    coverage_pct, coverage_tenths, relation_counts, binding_alerts,
  };
}

export function frameworkReadiness(
  crosswalkData: FrameworksCrosswalkData, review: Review, frameworkId: string,
): Required<FrameworkReadiness> {
  const entry = framework(crosswalkData, frameworkId);
  const mappings = crosswalkData.mappings.filter((edge) => edge.framework_id === frameworkId);
  const rows = new Map(review.rows.map((row) => [row.question_id, row]));
  return {
    ...summarize(entry, mappings, rows, crosswalkData.edition_bindings),
    mapped_controls: mappedControls(mappings, rows),
  };
}

export function allFrameworksReadiness(
  crosswalkData: FrameworksCrosswalkData, review: Review, includeControls = false,
): FrameworkReadiness[] {
  const byFramework = groupMappings(crosswalkData.mappings, 'framework_id');
  const rows = new Map(review.rows.map((row) => [row.question_id, row]));
  return crosswalkData.frameworks.map((entry) => {
    const mappings = byFramework.get(entry.id) ?? [];
    const result = summarize(entry, mappings, rows, crosswalkData.edition_bindings);
    if (includeControls) result.mapped_controls = mappedControls(mappings, rows);
    return result;
  });
}

export function composeCrosswalk(
  crosswalkData: FrameworksCrosswalkData, sourceFrameworkId: string, targetFrameworkId: string,
  review?: Review | null, scope?: { program?: string } | null,
): ComposedCrosswalk {
  const requested = [sourceFrameworkId, targetFrameworkId];
  for (const id of requested) framework(crosswalkData, id);

  const statuses = new Map(review?.rows.map((row) => [row.question_id, row.status]));
  const targets = groupMappings(crosswalkData.mappings.filter((edge) => edge.framework_id === targetFrameworkId), 'question_id');

  const pairs: ComposedEdge[] = [];
  for (const src of crosswalkData.mappings) {
    if (src.framework_id !== sourceFrameworkId) continue;
    const inverse = IR8477_INVERSE[src.relation];
    for (const tgt of targets.get(src.question_id) ?? []) {
      pairs.push({
        question_id: src.question_id,
        source_control: src.control_ref,
        target_control: tgt.control_ref,
        source_to_pivot: inverse,
        pivot_to_target: tgt.relation,
        composed_relation: composeRelation(inverse, tgt.relation),
        status: statuses.get(src.question_id) ?? null,
      });
    }
  }

  const warnings: ComposedCrosswalk['warnings'] = [];
  for (const binding of crosswalkData.edition_bindings) {
    if (!requested.includes(binding.source_framework) && binding.program !== scope?.program) continue;
    for (const edition of binding.conflicts_with) {
      if (requested.includes(edition)) {
        warnings.push({ code: 'R004_EDITION_SUBSTITUTION', requested_framework: edition, ...binding });
      }
    }
  }
  return {
    source_framework_id: sourceFrameworkId,
    target_framework_id: targetFrameworkId,
    shared_question_ids: [...new Set(pairs.map((pair) => pair.question_id))],
    pairs,
    warnings,
  };
}
