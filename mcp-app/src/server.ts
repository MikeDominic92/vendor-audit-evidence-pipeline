import { readFile } from 'node:fs/promises';
import { McpServer, type ToolCallback } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ListToolsRequestSchema, type CallToolResult, type Tool } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import {
  DEFAULT_PAYLOAD, DEFAULT_QUERY, DORA, FEATURED_PACKET, frameworkIds, vendors,
} from './engine-bridge.ts';
import { createSession, tabs } from './state.ts';

const server = new McpServer(
  { name: 'vendoraudit', version: '1.0.0' },
  { capabilities: { tools: {}, resources: {} } },
);
const session = createSession();
const MiB = 1024 * 1024;
const uri = 'ui://vendoraudit/app.html';
const mimeType = 'text/html;profile=mcp-app';
const resourceMeta = {
  ui: {
    prefersBorder: false,
    csp: { connectDomains: [], resourceDomains: [], frameDomains: [], baseUriDomains: [] },
  },
};

server.registerResource('VendorAuditAI', uri, { mimeType, _meta: resourceMeta }, async () => {
  const file = process.env.VENDORAUDIT_APP_HTML || new URL('./app.html', import.meta.url);
  const text = await readFile(file, 'utf8');
  if (!text.trim() || Buffer.byteLength(text) >= 10 * MiB) throw new Error('Invalid app HTML size.');
  return { contents: [{ uri, mimeType, text, _meta: resourceMeta }] };
});

const modelMeta = { ui: { resourceUri: uri } };
const appMeta = { ui: { visibility: ['app'] } };
const launchMeta = {
  ...modelMeta,
  'com.google.antigravity/ui': {
    entrypoints: ['aux_pane', 'global'].map(type => ({ type, title: 'VendorAuditAI' })),
  },
};

const metadata = { launch: launchMeta, model: modelMeta, app: appMeta };
const modelTools: Tool[] = [];
const appTools: Tool[] = [];
function register<T extends z.ZodObject>(
  name: string, description: string, audience: keyof typeof metadata, inputSchema: T, handler: ToolCallback<T>,
) {
  const _meta = metadata[audience];
  server.registerTool(name, { description, _meta, inputSchema }, handler);
  const catalog = audience === 'app' ? appTools : modelTools;
  catalog.push({
    name, description, _meta,
    inputSchema: z.toJSONSchema(inputSchema, { io: 'input' }) as Tool['inputSchema'],
  });
}

// Only hosts that understand UI visibility need to discover the app's helpers.
// Keep SDK dispatch and schema validation for all calls, including direct stdio tests.
server.server.setRequestHandler(ListToolsRequestSchema, () => {
  const ui = server.server.getClientCapabilities()?.extensions?.['io.modelcontextprotocol/ui'];
  return { tools: ui ? [...modelTools, ...appTools] : modelTools };
});

function reply(text: string, structuredContent: Record<string, unknown>): CallToolResult {
  const result = { content: [{ type: 'text' as const, text }], structuredContent };
  if (Buffer.byteLength(JSON.stringify(result)) >= MiB) throw new Error('Tool result exceeds 1 MiB.');
  return result;
}

function workspace() {
  const data = session.getSnapshot();
  return reply(
    `${data.packet_id} ${data.vendor} · ${data.score}/100 (${data.band}) · ` +
    `${data.verified_quotes}/${data.total_questions} verified quotes · ${data.injections_blocked} blocked · rev #${data.revision}`,
    data,
  );
}

const packet_id = z.enum(vendors.map(v => v.packet_id)).optional();
const framework = z.enum(frameworkIds).optional();
const query = z.string().max(2048);
const probeInput = z.strictObject({ packet_id, payload: z.string().max(4096).optional() });
// Quarantine records include the original line. Bound both dimensions before committing edits.
const documentText = z.string().max(12000).refine(text => text.split('\n').length <= 256, {
  message: 'Use up to 256 evidence lines per document.',
});

register('open_vendoraudit', 'Open the synthetic evidence workspace. Omit arguments to resume this session.',
  'launch', z.strictObject({ packet_id, tab: z.enum(tabs).optional() }), args => {
    session.selectPacket(args.packet_id ?? session.selectedPacketId, args.tab);
    return workspace();
  });

register('inspect_vendor_packet', 'Review synthetic vendor claims against source quotes. Defaults to VP-01.',
  'model', z.strictObject({ packet_id }), args => {
    session.selectPacket(args.packet_id ?? FEATURED_PACKET, 'workbench');
    return workspace();
  });

function runProbe(id: string, payload = DEFAULT_PAYLOAD) {
  const run = session.runProbe(id, payload);
  return reply(`${id} · ${run.forged} forged / ${run.rejected} rejected / ${run.promoted} promoted.`, run);
}

register('test_prompt_injection', 'Test the quote gate with a simulated injection. Defaults to VP-01.',
  'model', probeInput, args => runProbe(args.packet_id ?? FEATURED_PACKET, args.payload));

register('query_crosswalk_ilma', 'Check framework readiness and search cited policy guidance for the active vendor.',
  'model', z.strictObject({ query: query.optional(), framework_id: framework }), args => {
    const data = session.ask(session.selectedPacketId, args.query ?? DEFAULT_QUERY, args.framework_id ?? DORA);
    const { short_name, coverage_pct } = data.readiness;
    const citation = data.matched_cards[0]?.card_id;
    const finding = citation ? `${citation} · ${data.answer.split('\n')[0]}` : data.answer;
    return reply(`${short_name} · ${coverage_pct} coverage. ${finding}`, data);
  });

register('app_verify_quote', 'Read live evidence, replace or restore a document, or stamp one verified quote.',
  'app', z.strictObject({
    packet_id, doc: z.string().max(64).optional(), text: documentText.optional(),
    restore: z.boolean().optional(), approve_qid: z.string().max(32).optional(),
  }), args => {
    const id = args.packet_id ?? session.selectedPacketId;
    const doc = args.doc ?? 'security_policy';
    if ([args.restore, args.text !== undefined, args.approve_qid !== undefined].filter(Boolean).length > 1) {
      throw new RangeError('Choose one evidence change per call.');
    }
    if (args.restore) session.restoreDoc(id, doc);
    else if (args.text !== undefined) session.updateDocText(id, doc, args.text);
    else if (args.approve_qid !== undefined) session.approveRow(id, args.approve_qid);
    else session.selectPacket(id);
    return workspace();
  });

register('app_run_injection_probe', 'Run a probe on the current evidence without changing it.',
  'app', probeInput, args => runProbe(args.packet_id ?? session.selectedPacketId, args.payload));

register('app_compose_crosswalk', 'Compare standards through shared questions using NIST IR 8477.',
  'app', z.strictObject({ packet_id, source_framework: framework, target_framework: framework, selected_framework: framework }),
  args => {
    const current = session.selection;
    const data = session.compose(args.packet_id ?? session.selectedPacketId, {
      source: args.source_framework ?? current.source,
      target: args.target_framework ?? current.target,
      selected: args.selected_framework ?? current.selected,
    });
    const warnings = data.composition.warnings.map(w => w.code).join(', ');
    return reply(`${data.frameworks.length} standards · ${data.composition.pairs.length} control pairs. ${warnings}`.trim(), data);
  });

register('app_ask_ilma', 'Search knowledge cards with vendor context and grounded citations.',
  'app', z.strictObject({ packet_id, query }), args => {
    const data = session.ask(args.packet_id ?? session.selectedPacketId, args.query);
    const citations = data.matched_cards.map(c => c.card_id).join(', ');
    return reply(citations || data.answer, data);
  });

await server.connect(new StdioServerTransport());
