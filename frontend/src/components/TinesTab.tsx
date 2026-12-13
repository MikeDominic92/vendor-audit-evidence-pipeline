import { useMemo, useState } from 'react';
import { buildStory, serializeStory, STAGES } from '../engine/tines.ts';
import { copyText, downloadText } from '../lib/browser.ts';
import { CheckIcon, CopyIcon, DownloadIcon, FlowIcon, ShieldIcon } from './Icons.tsx';
import { JsonView } from './JsonView.tsx';
import '../styles/cmd-tabs.css';

const TYPE_LABEL: Record<string, string> = {
  'Agents::WebhookAgent': 'Webhook',
  'Agents::HTTPRequestAgent': 'HTTP',
  'Agents::TriggerAgent': 'Trigger',
  'Agents::EventTransformationAgent': 'Explode',
};
const COL_W = 152;
const ROW_H = 92;
const NODE_W = 128;
const NODE_H = 70;
const PAD_X = 16;
const PAD_Y = 18;

type Story = ReturnType<typeof buildStory>;

/** Column = longest path from the entry agent; rows stack siblings around the main spine. */
function layout(story: Story) {
  const n = story.agents.length;
  const depth = new Array<number>(n).fill(0);
  for (let pass = 0; pass < n; pass++) for (const l of story.links) depth[l.receiver] = Math.max(depth[l.receiver], depth[l.source] + 1);
  const cols = new Map<number, number[]>();
  depth.forEach((d, i) => cols.set(d, [...(cols.get(d) ?? []), i]));
  const rowsMax = Math.max(...[...cols.values()].map((c) => c.length));
  const spine = Math.floor((rowsMax - 1) / 2);
  const pos: { x: number; y: number }[] = [];
  for (const [d, members] of cols) {
    const start = members.length === 1 ? spine : members.length === 2 ? spine : spine - Math.floor((members.length - 1) / 2);
    members.forEach((i, k) => { pos[i] = { x: PAD_X + d * COL_W, y: PAD_Y + (start + k) * ROW_H }; });
  }
  const width = PAD_X * 2 + Math.max(...depth) * COL_W + NODE_W;
  const height = PAD_Y * 2 + (rowsMax - 1) * ROW_H + NODE_H;
  return { pos, width, height };
}

export function TinesTab() {
  const story = useMemo(() => buildStory(), []);
  const json = useMemo(() => serializeStory(story), [story]);
  const { pos, width, height } = useMemo(() => layout(story), [story]);
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');
  const [sel, setSel] = useState(2);
  const agent = story.agents[sel];
  const agentJson = useMemo(() => JSON.stringify(agent, null, 2), [agent]);
  const stageOf = (i: number) => Number(/^Stage (\d)/.exec(story.agents[i].description)?.[1] ?? 0);
  const activeStage = stageOf(sel);
  const activeStageName = STAGES[activeStage - 1] ?? '';
  const inbound = story.links.filter((l) => l.receiver === sel).map((l) => story.agents[l.source].name);
  const outbound = story.links.filter((l) => l.source === sel).map((l) => story.agents[l.receiver].name);
  const webhookPath = String(story.agents[0].options.path);

  return (
    <div className="tab-page cmd-tab-page">
      <div className="page-head">
        <div className="page-title">
          <p className="eyebrow">Tines Story Export · SOAR</p>
          <h2>Flat Tines story, import-ready</h2>
          <p className="page-sub">One flat SOAR (Security Orchestration, Automation, and Response) workflow story with six stages, {story.agents.length} actions, and {story.links.length} links. No embedded substories, no Send to Story actions, placeholder webhook paths, tenant Resources instead of hard-coded hosts, and no email addresses.</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn btn-secondary" data-testid="copy-json" onClick={async () => setCopied((await copyText(json)) ? 'ok' : 'fail')}>
            {copied === 'ok' ? <CheckIcon /> : <CopyIcon />} Copy JSON
          </button>
          <button type="button" className="btn btn-primary" data-testid="download-tines" onClick={() => downloadText('vendor_audit_evidence_pipeline.tines.json', json)}>
            <DownloadIcon /> Download .tines.json
          </button>
        </div>
      </div>

      {copied !== 'idle' && (
        <p className={`callout ${copied === 'ok' ? 'callout-ok' : 'callout-warn'}`} role="status">
          {copied === 'ok' ? <><CheckIcon /><span>Copied</span></> : <span>Copy blocked by the browser: select the JSON below.</span>}
        </p>
      )}

      <section className="cmd-soar-spec" aria-label="SOAR story specification">
        <div className="cmd-spec-cell">
          <span className="cmd-spec-label">schema_version</span>
          <p className="cmd-spec-value"><span className="mono">{story.schema_version}</span><span className="cmd-spec-unit">Tines JSON</span></p>
        </div>
        <div className="cmd-spec-cell">
          <span className="cmd-spec-label">Actions</span>
          <p className="cmd-spec-value"><span className="mono">{story.agents.length}</span><span className="cmd-spec-unit">agents</span></p>
        </div>
        <div className="cmd-spec-cell">
          <span className="cmd-spec-label">Links</span>
          <p className="cmd-spec-value"><span className="mono">{story.links.length}</span><span className="cmd-spec-unit">directed</span></p>
        </div>
        <div className="cmd-spec-cell">
          <span className="cmd-spec-label">Substories</span>
          <p className="cmd-spec-value"><span className="mono">{story.send_to_stories.length}</span><span className="cmd-spec-unit">flat story</span></p>
        </div>
        <div className="cmd-spec-cell">
          <span className="cmd-spec-label">Webhook path</span>
          <p className="cmd-spec-value is-path"><span className="mono" title={webhookPath}>{webhookPath.slice(0, 12)}...</span></p>
        </div>
      </section>

      <section className="card flow-card cmd-flow-card" aria-labelledby="flow-h">
        <div className="card-head">
          <div>
            <h3 id="flow-h" className="card-title"><FlowIcon /> SOAR architecture flow</h3>
            <p className="card-sub">Built from the exported agents and links. Select a node to inspect its wiring and action config.</p>
          </div>
          <ol className="stage-legend cmd-stage-legend" aria-label="Story stages">
            {STAGES.map((s, i) => (
              <li key={s} className={activeStage === i + 1 ? 'is-active' : undefined}>
                <span className="stage-n">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        </div>

        <div className="cmd-flow-layout">
          <div className="cmd-flow-canvas-wrap" tabIndex={0} role="region" aria-label="Story flow diagram">
            <div className="flow-canvas" style={{ width, height }}>
              <svg className="flow-edges" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" focusable={false}>
                <defs>
                  <marker id="flow-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M0 1 L9 5 L0 9 z" className="edge-head" />
                  </marker>
                  <marker id="flow-arrow-on" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M0 1 L9 5 L0 9 z" className="edge-head is-on" />
                  </marker>
                </defs>
                {story.links.map((l, k) => {
                  const a = pos[l.source];
                  const b = pos[l.receiver];
                  const sx = a.x + NODE_W;
                  const sy = a.y + NODE_H / 2;
                  const tx = b.x - 2;
                  const ty = b.y + NODE_H / 2;
                  const dx = Math.max(24, (tx - sx) / 2);
                  const on = l.source === sel || l.receiver === sel;
                  return (
                    <path
                      key={k}
                      className={`edge${on ? ' is-on' : ''}`}
                      d={`M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`}
                      markerEnd={`url(#${on ? 'flow-arrow-on' : 'flow-arrow'})`}
                    />
                  );
                })}
              </svg>
              {story.agents.map((ag, i) => (
                <button
                  key={ag.guid}
                  type="button"
                  className={`flow-node cmd-flow-node${i === 2 ? ' is-gate' : ''}`}
                  style={{ left: pos[i].x, top: pos[i].y, width: NODE_W, height: NODE_H }}
                  aria-pressed={sel === i}
                  onClick={() => setSel(i)}
                  data-testid={`flow-node-${i}`}
                >
                  <span className="fn-type">{TYPE_LABEL[ag.type] ?? ag.type.replace('Agents::', '')} · S{stageOf(i)}</span>
                  <span className="fn-label">{ag.name}</span>
                </button>
              ))}
            </div>
          </div>

          <aside className="cmd-inspector" aria-label="Selected agent">
            <div className="cmd-inspector-head">
              <div className="cmd-inspector-kicker">
                <p className="eyebrow">Additional details</p>
                {sel === 2 ? (
                  <span className="tag tag-warn"><ShieldIcon /> Quote gate</span>
                ) : (
                  <span className="tag tag-accent">Stage {activeStage} of {STAGES.length}</span>
                )}
              </div>
              <h4 className="cmd-inspector-title">{agent.name}</h4>
              <p className="cmd-inspector-desc">{agent.description.replace(/^Stage \d: (.)/, (_m, c: string) => c.toUpperCase())}</p>
            </div>

            <dl className="cmd-meta-list">
              <div className="cmd-meta-row">
                <dt>Stage</dt>
                <dd>Stage {activeStage}{activeStageName ? ` · ${activeStageName}` : ''}</dd>
              </div>
              <div className="cmd-meta-row">
                <dt>Type</dt>
                <dd className="mono">{agent.type.replace('Agents::', '')}</dd>
              </div>
              <div className="cmd-meta-row">
                <dt>From</dt>
                <dd>{inbound.length ? inbound.join(', ') : 'Entry point'}</dd>
              </div>
              <div className="cmd-meta-row">
                <dt>To</dt>
                <dd>{outbound.length ? outbound.join(', ') : 'Terminal action'}</dd>
              </div>
            </dl>

            <p className="cmd-inspector-json-head">Agent configuration</p>
            <JsonView json={agentJson} label={`${agent.name} agent JSON`} testId="tines-agent-json" className="json-compact" />
          </aside>
        </div>
      </section>

      <section className="card code-card" aria-labelledby="story-json-h">
        <div className="card-head">
          <div>
            <h3 id="story-json-h" className="card-title">Story JSON</h3>
            <p className="card-sub">Byte-identical to <code className="mono">tines/vendor_audit_evidence_pipeline.tines.json</code> · {(json.length / 1024).toFixed(1)} KB</p>
          </div>
        </div>
        <JsonView json={json} label="Tines story JSON preview" testId="tines-preview" />
      </section>
    </div>
  );
}
