// Map gate-verified (whitespace-normalized) quotes back to raw packet text so <mark> highlights land exactly.
import type { QuarantineLine } from '../engine/types.ts';

const WS = new Set([' ', '\t', '\n', '\r', '\f', '\v']);

/** Normalized text plus, for each normalized index, the raw index it came from. */
export function normalizeWithMap(raw: string): { norm: string; map: number[] } {
  let norm = '';
  const map: number[] = [];
  let pendingSpace = -1;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (WS.has(ch)) {
      if (norm.length > 0 && pendingSpace < 0) pendingSpace = i;
      continue;
    }
    if (pendingSpace >= 0) {
      norm += ' ';
      map.push(pendingSpace);
      pendingSpace = -1;
    }
    norm += ch;
    map.push(i);
  }
  return { norm, map };
}

export interface Range { start: number; end: number; qid: string }

export function lineRanges(raw: string): [number, number][] {
  const out: [number, number][] = [];
  let start = 0;
  for (let i = 0; i <= raw.length; i++) {
    if (i === raw.length || raw[i] === '\n') {
      out.push([start, i]);
      start = i + 1;
    }
  }
  return out;
}

export function findQuoteRanges(raw: string, quotes: { qid: string; quote: string }[], quarantine: QuarantineLine[]): Range[] {
  const { norm, map } = normalizeWithMap(raw);
  const lines = lineRanges(raw);
  const blocked = quarantine.map((q) => lines[q.line_index]).filter(Boolean);
  const out: Range[] = [];
  for (const { qid, quote } of quotes) {
    if (!quote) continue;
    let from = 0;
    for (;;) {
      const at = norm.indexOf(quote, from);
      if (at < 0) break;
      const start = map[at];
      const end = map[at + quote.length - 1] + 1;
      if (!blocked.some(([s, e]) => start < e && s < end)) {
        out.push({ start, end, qid });
        break;
      }
      from = at + 1;
    }
  }
  return out.sort((a, b) => a.start - b.start);
}
