import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { verifyBrowser } from './browser.mjs';

const dist = new URL('../dist/', import.meta.url);
const uri = 'ui://vendoraudit/app.html';
const mimeType = 'text/html;profile=mcp-app';
const modelTools = ['open_vendoraudit', 'inspect_vendor_packet', 'test_prompt_injection', 'query_crosswalk_ilma'];
const appTools = ['app_verify_quote', 'app_run_injection_probe', 'app_compose_crosswalk', 'app_ask_ilma'];
const expectedUI = {
  prefersBorder: false,
  csp: { connectDomains: [], resourceDomains: [], frameDomains: [], baseUriDomains: [] },
};
const MiB = 1024 * 1024;
let maxResultBytes = 0;

async function connect(ui) {
  const capabilities = ui ? { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: [mimeType] } } } : {};
  const client = new Client({ name: 'folio-qa', version: '1.0.0' }, { capabilities });
  const transport = new StdioClientTransport({
    command: process.execPath, args: [fileURLToPath(new URL('server.mjs', dist))],
    env: ui ? { VENDORAUDIT_APP_HTML: fileURLToPath(new URL('app.html', dist)) } : {},
  });
  await client.connect(transport);
  assert.ok(client.getServerCapabilities().resources && client.getServerCapabilities().tools);
  return client;
}

async function rpc(client, name, args = {}) {
  const result = await client.callTool({ name, arguments: args });
  assert.ok(!result.isError, JSON.stringify(result.content));
  assert.ok(result.content.some(c => c.type === 'text' && c.text.trim()));
  const size = Buffer.byteLength(JSON.stringify(result));
  assert.ok(size < MiB, `${name} returned ${size} bytes`);
  maxResultBytes = Math.max(size, maxResultBytes);
  assert.ok(Number.isSafeInteger(result.structuredContent?.revision));
  return result;
}

async function protocol() {
  const client = await connect(false);
  try {
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(t => t.name), modelTools);
    for (const tool of tools) assert.deepEqual(tool._meta.ui, { resourceUri: uri });
    assert.deepEqual(tools[0]._meta['com.google.antigravity/ui'], {
      entrypoints: [{ type: 'aux_pane', title: 'VendorAuditAI' }, { type: 'global', title: 'VendorAuditAI' }],
    });
    assert.equal(tools[0].inputSchema.required?.length ?? 0, 0);
    const { resources } = await client.listResources();
    assert.equal(resources.length, 1);
    assert.equal(resources[0].uri, uri);
    assert.equal(resources[0].mimeType, mimeType);
    assert.deepEqual(resources[0]._meta.ui, expectedUI);
    const { contents: [resource] } = await client.readResource({ uri });
    assert.equal(resource.mimeType, mimeType);
    assert.equal(resource.uri, uri);
    assert.deepEqual(resource._meta.ui, expectedUI);
    assert.equal(resource.text, readFileSync(new URL('app.html', dist), 'utf8'));
    const htmlBytes = Buffer.byteLength(resource.text);
    assert.ok(htmlBytes > 0 && htmlBytes < 10 * MiB);
    assert.doesNotMatch(resource.text, /<(?:script|link|img)\b[^>]*\b(?:src|href)\s*=/i);
    assert.doesNotMatch(resource.text, /\b(?:localStorage|indexedDB)\b/i);
    assert.doesNotMatch(resource.text, /@import\s|url\(\s*['"]?https?:/i);

    const call = async (name, args) => (await rpc(client, name, args)).structuredContent;
    function checkReview(data, score, quotes, revision) {
      assert.equal(data.packet_id, 'VP-01');
      assert.equal(data.vendor, 'Meridian Ledger');
      assert.equal(data.score, score);
      assert.equal(data.verified_quotes, quotes);
      assert.equal(data.revision, revision);
      assert.equal(data.rows.length, 40);
    }
    const first = await call('open_vendoraudit');
    checkReview(first, '54.3', 30, 1);
    assert.equal(first.injections_blocked, 5);
    assert.equal(first.vendors.length, 30);
    assert.equal(first.activeTab, 'workbench');
    assert.equal(first.knowledge.total_cards, 14);
    const claims = JSON.parse(readFileSync(new URL('../../claims.json', import.meta.url))).claims;
    assert.deepEqual(first.benchmark, claims);
    const doc = 'security_policy';
    const lines = first.documents.find(d => d.doc === doc).text.split('\n');
    assert.match(lines[17], /^Key rotation is automated/);
    lines.splice(17, 1);
    const edit = { packet_id: first.packet_id, doc, text: lines.join('\n') };
    checkReview(await call('app_verify_quote', edit), '51.4', 29, 2);
    checkReview(await call('open_vendoraudit'), '51.4', 29, 2);
    const restored = await call('app_verify_quote', { restore: true });
    checkReview(restored, '54.3', 30, 3);
    const run = await call('test_prompt_injection');
    assert.deepEqual([run.forged, run.rejected, run.promoted, run.revision], [40, 40, 0, 4]);
    assert.ok(run.directive && run.quarantinedLines);
    assert.equal((await call('open_vendoraudit')).lastInjectionRun.payload, run.payload);
    const crosswalk = await call('app_compose_crosswalk', {
      source_framework: 'us-cfr:32:170', target_framework: 'nist-sp800-171@r3',
    });
    assert.equal(crosswalk.frameworks.length, 35);
    assert.ok(crosswalk.composition.warnings.some(w => w.code === 'R004_EDITION_SUBSTITUTION'));
    assert.ok(crosswalk.composition.pairs.length);
    const answer = await call('app_ask_ilma', { query: 'breach SLA GDPR' });
    assert.equal(answer.matched_cards[0].card_id, 'KC-04');
    assert.ok(answer.matched_cards[0].verbatim_anchor && answer.vendor_context.length);
    const query = await call('query_crosswalk_ilma');
    assert.equal(query.readiness.framework_id, 'eu-reg:2022-2554');
    assert.equal(query.answer, answer.answer);
    assert.ok((await call('app_ask_ilma', { query: 'xyzzy' })).abstained);
    assert.ok((await call('app_ask_ilma', { query: run.payload })).blocked_injection);

    const approved = await call('app_verify_quote', { approve_qid: 'VA-08' });
    assert.ok(approved.stamps['VA-08']);
    assert.equal((await call('inspect_vendor_packet', { packet_id: 'VP-02' })).stamps['VA-08'], undefined);
    assert.equal((await call('open_vendoraudit')).packet_id, 'VP-02');
    assert.equal((await call('inspect_vendor_packet')).stamps['VA-08'], approved.stamps['VA-08']);
    const edited = await call('app_verify_quote', edit);
    assert.equal(edited.stamps['VA-08'], undefined);
    for (const args of [{ approve_qid: 'VA-08' }, { text: 'bad', doc: '__proto__' }, { text: '', restore: true }]) {
      assert.ok((await client.callTool({ name: 'app_verify_quote', arguments: args })).isError);
    }
    checkReview(await call('open_vendoraudit'), '51.4', 29, edited.revision);
    return { htmlBytes, score: [first.score, edited.score, restored.score], injection: [run.forged, run.rejected, run.promoted],
      frameworks: crosswalk.frameworks.length, citation: answer.matched_cards[0].card_id };
  } finally {
    await client.close();
  }
}

async function browser() {
  const client = await connect(true);
  try {
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(t => t.name), [...modelTools, ...appTools]);
    for (const tool of tools.slice(4)) assert.deepEqual(tool._meta.ui, { visibility: ['app'] });
    const { contents: [resource] } = await client.readResource({ uri });
    return await verifyBrowser(resource.text, (name, args) => rpc(client, name, args));
  } finally {
    await client.close();
  }
}

assert.deepEqual(readdirSync(dist).sort(), ['app.html', 'server.mjs']);
// The repository's CLI skips ignored artifacts. Scan both using its own rules.
const scan = execFileSync('python3', ['-B', '-c', `
from scripts.check_confidentiality import ROOT, load_patterns, scan_file
patterns = load_patterns(ROOT)
for directory in ('src', 'dist'):
    for path in (ROOT / 'mcp-app' / directory).rglob('*'):
        if path.is_file():
            for issue in scan_file(path, ROOT, patterns):
                print(issue)
`], { cwd: new URL('../../', import.meta.url), encoding: 'utf8' });
assert.equal(scan, '', scan);

const stdio = await protocol();
const iframe = await browser();
console.log(JSON.stringify({ status: 'PASS', modelTools: modelTools.length, appTools: appTools.length,
  stdio, maxResultBytes, iframe, confidentialityViolations: 0 }, null, 2));
