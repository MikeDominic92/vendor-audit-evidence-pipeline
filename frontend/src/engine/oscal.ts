// Twin of backend/app/oscal.py: OSCAL 1.2.1 assessment-results (plural group-as names throughout).
import { labelToOscalId, vaUuid5 } from './ids.ts';
import type { Packet, Question, Review } from './types.ts';

export const OSCAL_VERSION = '1.2.1';
const TS = '2026-12-07T00:00:00Z';
const NS = 'https://vendoraudit.invalid/ns/oscal';
const prop = (name: string, value: string) => ({ name, ns: NS, value });

export function assessmentResults(questions: Question[], packet: Pick<Packet, 'packet_id' | 'vendor' | 'domain'>, review: Review) {
  const pid = packet.packet_id;
  const rows = new Map(review.rows.map((r) => [r.question_id, r]));
  const controlIds: string[] = [];
  for (const q of questions) for (const label of q.nist_800_53) {
    const cid = labelToOscalId(label);
    if (!controlIds.includes(cid)) controlIds.push(cid);
  }
  const observations: Record<string, unknown>[] = [];
  const findings: Record<string, unknown>[] = [];
  for (const q of questions) {
    const r = rows.get(q.id)!;
    const obsUuid = vaUuid5(`${pid}:observation:${q.id}:${r.status}:${r.evidence_quote}`);
    let desc: string;
    let evidence: { description: string }[] = [];
    if (r.gate_verdict === 'verified') {
      desc = `Verbatim quote verified in ${r.doc} page ${r.page}.`;
      evidence = [{ description: `"${r.evidence_quote}" (${r.doc}, page ${r.page})` }];
    } else {
      desc = r.rejection_reason || 'Extractor reported insufficient evidence.';
    }
    const obs: Record<string, unknown> = {
      uuid: obsUuid,
      title: `${q.id} evidence check`,
      description: desc,
      props: [prop('question-id', q.id), prop('gate-verdict', r.gate_verdict)],
      methods: ['EXAMINE'],
      collected: TS,
    };
    if (evidence.length) obs['relevant-evidence'] = evidence;
    observations.push(obs);
    findings.push({
      uuid: vaUuid5(`${pid}:finding:${q.id}:${r.status}`),
      title: `${q.id}: ${q.question}`,
      description: `Gate status ${r.status} for ${q.nist_800_53.join(', ')}.`,
      props: [prop('question-id', q.id), prop('status', r.status), prop('bucket', r.bucket)],
      target: {
        type: 'objective-id',
        'target-id': `${labelToOscalId(q.nist_800_53[0])}_obj`,
        status: { state: r.status === 'met' ? 'satisfied' : 'not-satisfied' },
      },
      'related-observations': [{ 'observation-uuid': obsUuid }],
    });
  }
  const risk = review.risk;
  const digest = review.rows.map((r) => `${r.question_id}=${r.status}`).join('|');
  const apUuid = vaUuid5('vendoraudit-assessment-plan');
  return {
    'assessment-results': {
      uuid: vaUuid5(`${pid}:assessment-results:${digest}`),
      metadata: {
        title: `Vendor security review: ${packet.vendor} (${packet.domain})`,
        'last-modified': TS,
        version: '1.0.0',
        'oscal-version': OSCAL_VERSION,
        props: [prop('packet-id', pid), prop('synthetic-seed', '20261207')],
      },
      'import-ap': { href: `#${apUuid}` },
      results: [{
        uuid: vaUuid5(`${pid}:result:${digest}`),
        title: 'Verbatim quote gate and deterministic risk score',
        description: 'Candidate claims were verified against verbatim packet text before scoring. Risk was computed in code from verified statuses only.',
        start: TS,
        props: [
          prop('risk-band', risk.band),
          prop('risk-score', risk.score),
          prop('data-class', risk.data_class),
          prop('verified-quotes', String(review.verified_quotes)),
          prop('injections-blocked', String(review.injections_blocked)),
        ],
        'reviewed-controls': { 'control-selections': [{ 'include-controls': controlIds.map((c) => ({ 'control-id': c })) }] },
        observations,
        findings,
      }],
      'back-matter': {
        resources: [
          {
            uuid: apUuid,
            title: 'VendorAuditAI Deterministic Assessment Plan',
            description: 'Verbatim quote enforcement and 40-control deterministic vendor security assessment plan (seed 20261207).',
          },
        ],
      },
    },
  };
}
