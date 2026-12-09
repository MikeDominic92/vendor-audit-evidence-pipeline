import { useMemo, useState } from 'react';
import { buildStory, serializeStory, STAGES } from '../engine/tines.ts';
import { copyText, downloadText } from '../lib/browser.ts';
import { DownloadIcon } from './Icons.tsx';

export function TinesTab() {
  const story = useMemo(() => buildStory(), []);
  const json = useMemo(() => serializeStory(story), [story]);
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');

  return (
    <div className="panel-body">
      <div className="panel-head">
        <h2>Tines story export</h2>
        <p className="muted">One flat story, six stages, {story.agents.length} actions and {story.links.length} links. No embedded substories, no Send to Story actions, placeholder webhook and page paths, tenant Resources instead of hard-coded hosts, no email addresses.</p>
      </div>
      <StoryDiagram />
      <dl className="ledger ledger-wide">
        <div className="ledger-cell"><dt>schema_version</dt><dd className="mono">{story.schema_version}</dd></div>
        <div className="ledger-cell"><dt>Actions</dt><dd className="mono">{story.agents.length}</dd></div>
        <div className="ledger-cell"><dt>Substories</dt><dd className="mono">{story.send_to_stories.length}</dd></div>
        <div className="ledger-cell"><dt>Webhook path</dt><dd className="mono">{String(story.agents[0].options.path).slice(0, 12)}…</dd></div>
      </dl>
      <div className="toolbar">
        <button type="button" className="btn-secondary" data-testid="copy-json" onClick={async () => setCopied((await copyText(json)) ? 'ok' : 'fail')}>
          Copy JSON
        </button>
        {copied === 'ok' && <span className="ink-mark" role="status">COPIED</span>}
        {copied === 'fail' && <span className="ink-mark ink-fail" role="status">Copy blocked by the browser: select the JSON below</span>}
        <button type="button" className="btn-secondary" data-testid="download-tines" onClick={() => downloadText('vendor_audit_evidence_pipeline.tines.json', json)}>
          <DownloadIcon /> Download Tines Story (.json)
        </button>
      </div>
      <pre className="json-preview" tabIndex={0} aria-label="Tines story JSON preview" data-testid="tines-preview">{json}</pre>
    </div>
  );
}

function StoryDiagram() {
  const w = 1200;
  const nodeW = 166;
  const gap = (w - 40 - nodeW * 6) / 5;
  return (
    <figure className="story-figure">
      <svg viewBox={`0 0 ${w} 150`} width={w} height={150} role="img" aria-labelledby="story-svg-t" className="story-svg">
        <title id="story-svg-t">Six-stage flat Tines story: {STAGES.join(', then ')}</title>
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" className="svg-ink-fill" />
          </marker>
        </defs>
        {STAGES.map((s, i) => {
          const x = 20 + i * (nodeW + gap);
          const words = s.split(' ');
          const mid = Math.ceil(words.length / 2);
          const l1 = words.slice(0, mid).join(' ');
          const l2 = words.slice(mid).join(' ');
          return (
            <g key={s}>
              <rect x={x} y={34} width={nodeW} height={82} rx={2} className={i === 2 ? 'svg-node svg-node-gate' : 'svg-node'} />
              <text x={x + 12} y={58} className={i === 2 ? 'svg-num on-mark' : 'svg-num'}>{String(i + 1).padStart(2, '0')}</text>
              <text x={x + 12} y={82} className={i === 2 ? 'svg-label on-mark' : 'svg-label'}>{l1}</text>
              <text x={x + 12} y={102} className={i === 2 ? 'svg-label on-mark' : 'svg-label'}>{l2}</text>
              {i < STAGES.length - 1 && (
                <line x1={x + nodeW} y1={75} x2={x + nodeW + gap - 2} y2={75} className="svg-edge" markerEnd="url(#arrow)" />
              )}
            </g>
          );
        })}
        <text x={20} y={140} className="svg-caption">Stage 3 rejects unverifiable quotes before Stage 4 ever sees a status.</text>
      </svg>
      <ol className="story-list">
        {STAGES.map((s, i) => <li key={s}><span className="mono">{String(i + 1).padStart(2, '0')}</span> {s}</li>)}
      </ol>
    </figure>
  );
}
