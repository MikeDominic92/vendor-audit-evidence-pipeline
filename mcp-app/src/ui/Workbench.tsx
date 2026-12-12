import { useState, type ReactNode } from 'react';
import type { PanelProps } from './Folio.tsx';
import { Icon } from './icons.tsx';

function Evidence({ data: d, call, busy }: PanelProps) {
  const [docKey, setDocKey] = useState('security_policy');
  const doc = d.documents.find(item => item.doc === docKey)!;
  const lines = doc.text.split('\n');
  const demo = d.packet_id === d.featuredPacket && docKey === 'security_policy';
  const canDelete = demo && lines[17]?.startsWith('Key rotation is automated');
  const edited = d.editedDocs.includes(docKey);
  const change = (args: Record<string, unknown>) =>
    call('app_verify_quote', { packet_id: d.packet_id, doc: docKey, ...args });
  return <section className="sheet evidence">
    <h2><Icon name="folio" />Source document</h2>
    <select aria-label="Source document" value={docKey} onChange={e => setDocKey(e.target.value)}>
      {d.documents.map(doc => <option key={doc.doc} value={doc.doc}>{doc.title}</option>)}
    </select>
    {demo && <div className="excerpt">
      <div className="kicker">VA-08 &nbsp; / &nbsp; KEY ROTATION</div>
      {canDelete
        ? <blockquote><span>18</span><mark>{lines[17]}</mark></blockquote>
        : <p role="status">Line 18 is missing or changed. Check VA-08 in the quote ledger.</p>}
    </div>}
    <div className="actions">
      {demo && <button className="primary" disabled={busy || !canDelete} onClick={() =>
        change({ text: lines.filter((_, i) => i !== 17).join('\n') })}>
        <Icon name="cut" />Test delete Line 18 (54.3 -&gt; 51.4)
      </button>}
      {(demo || edited) && <button disabled={busy || !edited} onClick={() => change({ restore: true })}>
        <Icon name="restore" />Restore seed
      </button>}
    </div>
    <details open={!demo} key={docKey} className="document">
      <summary>Read document · {lines.length} lines</summary>
      <ol>{lines.map((line, i) => <li key={i}>{line}</li>)}</ol>
    </details>
  </section>;
}

export function Workbench({ children, ...props }: PanelProps & { children: ReactNode }) {
  const { data: d, busy, call } = props;
  const [filter, setFilter] = useState('verified');
  const featured = d.packet_id === d.featuredPacket;
  const rows = d.rows.filter(r => filter === 'all' || r.gate_verdict === filter);
  const highlighted = featured && d.rows.find(row => row.question_id === 'VA-08');
  if (highlighted) rows.sort((a, b) => Number(b === highlighted) - Number(a === highlighted));
  const title = (doc: string | null | undefined) => d.documents.find(item => item.doc === doc)?.title;

  return <>
    {d.quarantine.length > 0 && <details className="alert quarantine">
      <summary><Icon name="shield" /><strong>Security Quarantine</strong>
        <span>{d.quarantine.length} lines excluded</span><Icon name="down" />
      </summary>
      {d.quarantine.map(q => <p key={q.doc + '-' + q.line_index}>
        <b>{title(q.doc)} · Line {q.line_index + 1}</b><br />{q.line}
      </p>)}
    </details>}
    <div className="split">
      <div className="stack">
        <Evidence {...props} />
        {children}
      </div>
      <section className="sheet ledger">
        <div className="between">
          <h2><Icon name="quote" />Quote ledger</h2>
          <select aria-label="Filter quotes" value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="verified">Verified ({d.verified_quotes})</option>
            <option value="rejected">Rejected ({d.rejected_claims})</option>
            <option value="all">All ({d.total_questions})</option>
          </select>
        </div>
        {highlighted && highlighted.gate_verdict === 'rejected' && filter === 'verified' &&
          <p className="alert" role="status">VA-08 · {highlighted.rejection_reason}</p>}
        {rows.length === 0 && <p>No matching quotes.</p>}
        {rows.map(row => {
          const id = row.question_id;
          const stamp = d.stamps[id];
          const verified = row.gate_verdict === 'verified';
          return <article key={id}>
            <div className="meta"><code>{id}</code> {title(row.doc)} {row.page && ' · p. ' + row.page}</div>
            <h3>{d.questions[id]}</h3>
            {row.evidence_quote && <p>“{row.evidence_quote}”</p>}
            {row.rejection_reason && <p className="risk">{row.rejection_reason}</p>}
            <div className="between">
              <b className={row.status === 'met' ? 'good' : ''}>{row.status.replaceAll('_', ' ')}</b>
              {verified && (stamp
                ? <span className="good" role="status">Approved · {stamp}</span>
                : <button disabled={busy} aria-label={'Approve ' + id}
                    onClick={() => call('app_verify_quote', { packet_id: d.packet_id, approve_qid: id })}>
                    <Icon name="check" />Approve
                  </button>)}
            </div>
          </article>;
        })}
      </section>
    </div>
  </>;
}
