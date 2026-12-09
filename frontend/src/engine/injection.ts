// Twin of backend/app/injection.py.
import { RULES } from './rules.ts';
import { skeleton } from './text.ts';
import type { QuarantineLine } from './types.ts';

const PATTERNS: [string, RegExp][] = RULES.directive_patterns.map(([name, src]) => [name, new RegExp(src, 'g')]);

export interface Directive {
  pattern: string;
  text: string;
}

function searchFrom(rx: RegExp, view: string, pos: number): RegExpExecArray | null {
  rx.lastIndex = pos;
  return rx.exec(view);
}

export function findDirective(text: string): Directive | null {
  const view = skeleton(text);
  let best: { start: number; name: string; text: string } | null = null;
  for (const [name, rx] of PATTERNS) {
    const m = searchFrom(rx, view, 0);
    if (m && (best === null || m.index < best.start)) best = { start: m.index, name, text: m[0] };
  }
  return best ? { pattern: best.name, text: best.text } : null;
}

export function quarantineLines(docText: string): QuarantineLine[] {
  const lines = docText.split('\n');
  const parts: string[] = [];
  const spans: [number, number, number][] = [];
  let cursor = 0;
  lines.forEach((line, i) => {
    const sk = skeleton(line);
    if (!sk) return;
    if (parts.length) cursor += 1;
    spans.push([i, cursor, cursor + sk.length]);
    parts.push(sk);
    cursor += sk.length;
  });
  const view = parts.join(' ');
  const hits = new Map<number, Directive>();
  for (const [, start, end] of spans) {
    for (const [name, rx] of PATTERNS) {
      let pos = start;
      for (;;) {
        const m = searchFrom(rx, view, pos);
        if (m === null || m.index >= end) break;
        const mEnd = m.index + m[0].length;
        for (const [k, s0, e0] of spans) {
          if (s0 < mEnd && m.index < e0 && !hits.has(k)) hits.set(k, { pattern: name, text: m[0] });
        }
        pos = m.index + 1;
      }
    }
  }
  return [...hits.keys()]
    .sort((a, b) => a - b)
    .map((i) => ({ line_index: i, line: lines[i], pattern: hits.get(i)!.pattern, directive: hits.get(i)!.text }));
}
