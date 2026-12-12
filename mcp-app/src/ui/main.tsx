import { App, applyDocumentTheme, applyHostStyleVariables, type McpUiHostContext } from '@modelcontextprotocol/ext-apps';
import { createRoot } from 'react-dom/client';
import type { Workspace, ToolData } from '../state.ts';
import { Folio } from './Folio.tsx';
import './folio.css';

const app = new App({ name: 'VendorAuditAI', version: '1.0.0' });
const root = createRoot(document.getElementById('root')!);
let current: Workspace | undefined;
let connected = false;
let busy = false;
let notice = '';
let error = '';

function render() {
  const caps = app.getHostCapabilities();
  root.render(current ?
    <Folio data={current} call={call} busy={busy} notice={notice} error={error}
      attach={caps?.updateModelContext && (() => share('attach'))}
      send={caps?.message && (() => share('send'))} /> :
    <main><h1>VendorAuditAI</h1><p role="status">{error || notice || 'Opening workspace…'}</p></main>);
}

function applyHost(ctx?: McpUiHostContext) {
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
}

function report(reason: unknown) {
  error = reason instanceof Error ? reason.message : 'The host could not complete the request.';
  render();
}

type Result = Awaited<ReturnType<typeof app.callServerTool>>;

async function receive(result: Result, refreshing = false) {
  if (result.isError) {
    const message = result.content.find(c => c.type === 'text');
    throw new Error(message?.text ?? 'The server rejected this request.');
  }
  const data = result.structuredContent as ToolData;
  if (!data || typeof data.revision !== 'number') throw new Error('Missing workspace revision.');
  // A host may replay the original tool result after a remount.
  if (current && current.revision > data.revision) return;
  if ('documents' in data) {
    current = data;
  } else if (refreshing) {
    throw new Error('Could not read the current evidence.');
  } else if (current && current.packet_id === data.packet_id && data.revision === current.revision + 1) {
    // A compact result can update the matching revision without another round trip.
    const next = { ...current, revision: data.revision };
    if ('forged' in data) {
      current = { ...next, activeTab: 'injection', lastInjectionRun: data };
    } else if ('composition' in data) {
      current = {
        ...next, activeTab: 'query' in data ? 'policy' : 'crosswalk',
        standards: data, policy: 'query' in data ? data : null,
      };
    } else throw new Error('Unrecognized workspace update.');
  } else {
    return refresh();
  }
  notice = '';
  error = '';
  render();
}

async function refresh(): Promise<void> {
  const result = await app.callServerTool({ name: 'app_verify_quote', arguments: {} });
  await receive(result, true);
}

async function call(name: string, args: Record<string, unknown>) {
  if (busy || !connected) return;
  busy = true;
  error = notice = '';
  render();
  try {
    await receive(await app.callServerTool({ name, arguments: args }));
  } catch (e) {
    report(e);
  } finally {
    busy = false;
    render();
  }
}

async function share(action: 'attach' | 'send') {
  if (!current || busy) return;
  const d = current;
  // Only send computed findings, never raw packet text or probe payloads.
  const text = `${d.packet_id} ${d.vendor} · ${d.score}/100 (${d.band}) · ` +
    `${d.verified_quotes}/${d.total_questions} verified quotes · ${d.injections_blocked} blocked. ` +
    `Critical gaps: ${d.risk.critical_gaps.join(', ') || 'none'}. Revision ${d.revision}.`;
  const content = [{ type: 'text' as const, text }];
  busy = true;
  error = notice = '';
  render();
  try {
    const result = action === 'attach'
      ? await app.updateModelContext({ content })
      : await app.sendMessage({ role: 'user', content });
    if ('isError' in result && result.isError) throw new Error('The host declined this action.');
    notice = action === 'attach' ? 'Summary attached to your next message.' : 'Finding sent to chat.';
  } catch (e) {
    report(e);
  } finally {
    busy = false;
    render();
  }
}

app.ontoolinput = ({ arguments: args }) => {
  notice = typeof args?.packet_id === 'string' ? `Opening ${args.packet_id}…` : 'Opening workspace…';
  error = '';
  render();
};
app.ontoolresult = result => { void receive(result).catch(report); };
app.ontoolcancelled = ({ reason }) => { notice = reason || 'Tool call cancelled.'; render(); };
app.onhostcontextchanged = applyHost;

async function connect() {
  render();
  await app.connect();
  connected = true;
  const ctx = app.getHostContext();
  applyHost(ctx);
  render();
  // Asking for the live revision also covers hosts that don't replay a result.
  if (app.getHostCapabilities()?.serverTools) await refresh();
}

void connect().catch(report);
