// Twin of backend/app/tines.py: flat, import-ready Tines story (no embedded substories).
import { hex32 } from './ids.ts';

export const STAGES = [
  'Webhook Intake',
  'Claim Extraction',
  'Verbatim Quote Gate',
  'Deterministic Risk Scorer',
  '3-Bucket Router & Review Page',
  'OSCAL 1.2.1 Archive',
];
const API = '<<RESOURCE.vendoraudit_api_base>>';

function agent(kind: string, name: string, description: string, options: Record<string, unknown>) {
  return {
    type: `Agents::${kind}`,
    name,
    disabled: false,
    description,
    guid: hex32(`agent:${name}`),
    options,
    reporting: { time_saved_value: 0, time_saved_unit: 'minutes' },
    monitoring: { monitor_all_events: false, monitor_failures: true, monitor_no_events_emitted: null },
    template: { created_from_template_guid: null, created_from_template_version: null },
    width: null,
    schedule: null,
  };
}

function post(name: string, description: string, path: string, payload: Record<string, unknown>) {
  return agent('HTTPRequestAgent', name, description, {
    url: `${API}${path}`,
    content_type: 'json',
    method: 'post',
    payload,
    headers: { Authorization: 'Bearer <<CREDENTIAL.vendoraudit_api_token>>' },
  });
}

function bucket(name: string, value: string) {
  return agent('TriggerAgent', name, `Stage 5: pass rows whose gate bucket is ${value}.`, {
    rules: [{ type: 'field==value', value, path: '<<explode_gate_rows.row.bucket>>' }],
  });
}

export function buildStory() {
  const pagePath = hex32('page:review');
  const agents = [
    agent('WebhookAgent', 'Webhook Intake', 'Stage 1: receives a vendor evidence packet (three documents and metadata).', {
      path: hex32('webhook:intake'),
      secret: 'replace-on-import',
      verbs: 'post',
    }),
    post('Claim Extraction', 'Stage 2: candidate claims per question. Extraction proposes statuses and quotes; it never scores.', '/api/v1/extract', {
      documents: '<<webhook_intake.body.documents>>',
    }),
    post('Verbatim Quote Gate', 'Stage 3: rejects any claim whose quote is not verbatim, sits in a quarantined injection line, or contradicts its status.', '/api/v1/gate', {
      documents: '<<webhook_intake.body.documents>>',
      claims: '<<claim_extraction.body.claims>>',
    }),
    post('Deterministic Risk Scorer', 'Stage 4: weighted score and Risk Band from gate-verified statuses only.', '/api/v1/score', {
      statuses: '<<verbatim_quote_gate.body.statuses>>',
      data_class: '<<webhook_intake.body.data_class>>',
    }),
    agent('EventTransformationAgent', 'Explode Gate Rows', 'Stage 5: one event per questionnaire row for bucket routing.', {
      mode: 'explode',
      path: '=verbatim_quote_gate.body.rows',
      to: 'row',
    }),
    bucket('Bucket Exact Match', 'exact_match'),
    bucket('Bucket Human Review', 'human_review'),
    bucket('Bucket Insufficient Evidence', 'insufficient'),
    post('Bulk Approve Exact Matches', 'Stage 5: stamp verified exact matches in the review ledger.', '/api/v1/stamps', {
      review_id: '<<deterministic_risk_scorer.body.review_id>>',
      question_ids: ['<<explode_gate_rows.row.question_id>>'],
      approver: 'tines-story',
    }),
    agent('HTTPRequestAgent', 'Post to Review Page', 'Stage 5: queue cited rows on the human review page.', {
      url: `<<RESOURCE.tines_tenant_url>>/pages/${pagePath}`,
      content_type: 'json',
      method: 'post',
      payload: { row: '<<explode_gate_rows.row>>' },
    }),
    post('Route to SME', 'Stage 5: route unanswered rows to the subject matter expert queue.', '/api/v1/sme-routes', {
      review_id: '<<deterministic_risk_scorer.body.review_id>>',
      question_id: '<<explode_gate_rows.row.question_id>>',
      owner: '<<explode_gate_rows.row.domain>> SME',
    }),
    post('Archive OSCAL 1.2.1 Results', 'Stage 6: archive the OSCAL 1.2.1 assessment-results document.', '/api/v1/oscal/archive', {
      review_id: '<<deterministic_risk_scorer.body.review_id>>',
    }),
  ];
  const edges: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [3, 11], [4, 5], [4, 6], [4, 7], [5, 8], [6, 9], [7, 10]];
  const points: [number, number][] = [[0, 0], [0, 120], [0, 240], [0, 360], [-240, 480], [240, 480], [-420, 600], [-240, 600], [-60, 600], [-420, 720], [-240, 720], [-60, 720]];
  const layout: Record<string, [number, number]> = {};
  agents.forEach((a, i) => { layout[a.guid] = points[i]; });
  return {
    schema_version: 18,
    standard_lib_version: 51,
    action_runtime_version: 13,
    name: 'VendorAuditAI Evidence Pipeline',
    description: 'Flat six-stage vendor evidence pipeline: ' + STAGES.join(' -> ') + '.',
    guid: hex32('story'),
    slug: 'vendoraudit_evidence_pipeline',
    agents,
    diagram_notes: [],
    links: edges.map(([source, receiver]) => ({ source, receiver })),
    diagram_layout: JSON.stringify(layout),
    send_to_story_enabled: false,
    entry_agent_guid: null,
    exit_agent_guids: [],
    exit_agent_guid: null,
    keep_events_for: 604800,
    reporting_status: true,
    send_to_story_access: null,
    story_locked: false,
    monitor_failures: true,
    synchronous_webhooks_enabled: false,
    send_to_stories: [],
    form: null,
    forms: [],
    pages: [],
    tags: ['vendor-risk', 'grc'],
    time_saved_unit: 'minutes',
    time_saved_value: 0,
    exported_at: '2026-12-07T00:00:00Z',
    icon: ':clipboard:',
    integrations: [],
  };
}

export const serializeStory = (story: unknown): string => JSON.stringify(story, null, 2) + '\n';
