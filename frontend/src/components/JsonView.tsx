// Read-only, syntax-styled JSON viewer. Rendering only: copy and download always use the raw string,
// so export parity with the repository files is untouched.
import { memo, type ReactNode } from 'react';

const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;

function highlight(json: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let k = 0;
  for (const m of json.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    if (at > last) out.push(json.slice(last, at));
    if (m[1] !== undefined) {
      out.push(<span key={k++} className={m[2] ? 'j-key' : 'j-str'}>{m[1]}</span>);
      if (m[2]) out.push(m[2]);
    } else if (m[3] !== undefined) {
      out.push(<span key={k++} className="j-lit">{m[3]}</span>);
    } else {
      out.push(<span key={k++} className="j-num">{m[4]}</span>);
    }
    last = at + m[0].length;
  }
  if (last < json.length) out.push(json.slice(last));
  return out;
}

export const JsonView = memo(function JsonView({ json, label, testId, className = '' }: { json: string; label: string; testId?: string; className?: string }) {
  return (
    <pre className={`json-view mono ${className}`} tabIndex={0} role="region" aria-label={label} data-testid={testId}>
      <code>{highlight(json)}</code>
    </pre>
  );
});
