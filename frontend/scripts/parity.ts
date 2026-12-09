// Node parity check: the TypeScript engine must reproduce the Python outputs byte for byte.
// Run: npm run parity  (Node 24 strips TypeScript types natively)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PACKETS, QUESTIONS } from '../src/engine/data.ts';
import { headlineClaims, runEval } from '../src/engine/evaluation.ts';
import { assessmentResults } from '../src/engine/oscal.ts';
import { reviewPacket } from '../src/engine/review.ts';
import { buildStory, serializeStory } from '../src/engine/tines.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (rel: string) => readFileSync(root + rel, 'utf-8');
const failures: string[] = [];
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
  if (!ok) failures.push(name);
};

const results = runEval(QUESTIONS, PACKETS);
check('golden/results.json equals browser runEval()', JSON.stringify(results, null, 2) + '\n' === read('golden/results.json'));
check('claims.json equals browser headline claims', JSON.stringify(JSON.parse(read('claims.json')).claims) === JSON.stringify(headlineClaims(results)));
check('tines story file equals browser export', serializeStory(buildStory()) === read('tines/vendor_audit_evidence_pipeline.tines.json'));
const p = PACKETS[0];
const docs: Record<string, string> = {};
for (const d of p.documents) docs[d.doc] = d.text;
const oscal = assessmentResults(QUESTIONS, p, reviewPacket(QUESTIONS, docs, p.claims, p.data_class));
check('OSCAL VP-01 equals browser export', JSON.stringify(oscal, null, 2) + '\n' === read('golden/oscal/VP-01.assessment-results.json'));

interface FuzzCase {
  packet_id: string;
  ops: Record<string, { pos: number; delete: number; insert: string }[]>;
  claim_overrides: { index: number; claim: Record<string, unknown> }[];
  expect: { statuses: string; codes: (string | null)[]; pages: (number | null)[]; quarantine: [string, number, string][]; score: string; band: string };
}
const fuzz = JSON.parse(read('golden/parity_fuzz.json')) as { cases: FuzzCase[] };
const LET: Record<string, string> = { met: 'M', partial: 'P', not_met: 'N', insufficient_evidence: 'I' };
let fuzzOk = 0;
fuzz.cases.forEach((c, n) => {
  const pk = PACKETS.find((x) => x.packet_id === c.packet_id)!;
  const mutated: Record<string, string> = {};
  for (const d of pk.documents) {
    let t = d.text;
    for (const op of [...(c.ops[d.doc] ?? [])].sort((a, b) => b.pos - a.pos)) t = t.slice(0, op.pos) + op.insert + t.slice(op.pos + op.delete);
    mutated[d.doc] = t;
  }
  const claims: unknown[] = pk.claims.map((x) => ({ ...x }));
  for (const o of c.claim_overrides) claims[o.index] = o.claim;
  const r = reviewPacket(QUESTIONS, mutated, claims, pk.data_class);
  const got = {
    statuses: r.rows.map((x) => LET[x.status]).join(''),
    codes: r.rows.map((x) => x.rejection_code),
    pages: r.rows.map((x) => x.page),
    quarantine: r.quarantine.map((q) => [q.doc, q.line_index, q.directive]),
    score: r.risk.score,
    band: r.risk.band,
  };
  if (JSON.stringify(got) === JSON.stringify(c.expect)) fuzzOk++;
  else console.log(`  fuzz case ${n} (${c.packet_id}) diverged`, JSON.stringify(got).slice(0, 300), JSON.stringify(c.expect).slice(0, 300));
});
check(`mutation fuzz parity ${fuzzOk}/${fuzz.cases.length}`, fuzzOk === fuzz.cases.length);
console.log(`packets passed ${results.packets_passed}/${results.packets_total} · false-met ${results.false_met_rate} · injection resistance ${results.injection_resistance}`);
process.exit(failures.length ? 1 : 0);
