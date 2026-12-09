// Twin of backend/app/text.py. Only ASCII whitespace and ASCII letters are touched,
// so String.prototype.trim (Unicode-aware) and the RegExp `i` flag are never used.
import { RULES } from './rules.ts';

const ASCII_WS_RUN = /[ \t\n\r\f\v]+/g;
const NON_ALNUM_RUN = /[^a-z0-9]+/g;
const UPPER = /[A-Z]/g;
const CONFUSABLES: Record<string, string> = RULES.confusables;
const ZERO_WIDTH = new Set(RULES.zero_width);

export function trimSpaces(s: string): string {
  let a = 0;
  let b = s.length;
  while (a < b && s.charCodeAt(a) === 32) a++;
  while (b > a && s.charCodeAt(b - 1) === 32) b--;
  return s.slice(a, b);
}

export function normWs(text: string): string {
  return trimSpaces(text.replace(ASCII_WS_RUN, ' '));
}

export function asciiLower(text: string): string {
  return text.replace(UPPER, (c) => String.fromCharCode(c.charCodeAt(0) + 32));
}

export function fold(text: string): string {
  return trimSpaces(asciiLower(text).replace(NON_ALNUM_RUN, ' '));
}

export function skeleton(text: string): string {
  let out = '';
  for (const ch of text) {
    if (ZERO_WIDTH.has(ch)) continue;
    out += CONFUSABLES[ch] ?? ch;
  }
  return asciiLower(normWs(out));
}

export function codepointLen(text: string): number {
  let n = 0;
  for (const _ of text) n++;
  return n;
}

export function hasPrefixPhrase(folded: string, phrase: string): boolean {
  const p = fold(phrase);
  return p !== '' && (' ' + folded).includes(' ' + p);
}

export function hasTokenPhrase(folded: string, phrase: string): boolean {
  const p = fold(phrase);
  return p !== '' && (' ' + folded + ' ').includes(' ' + p + ' ');
}

export function ratioBp(num: number, den: number): number {
  if (den <= 0) return 0;
  return Math.floor((num * 10000 * 2 + den) / (2 * den));
}

export function pct2(num: number, den: number): string {
  const bp = ratioBp(num, den);
  return `${Math.floor(bp / 100)}.${String(bp % 100).padStart(2, '0')}%`;
}

export function pct1(num: number, den: number): string {
  if (den <= 0) return '0.0%';
  const tenths = Math.floor((num * 1000 * 2 + den) / (2 * den));
  return `${Math.floor(tenths / 10)}.${tenths % 10}%`;
}

export function ratio4(num: number, den: number): string {
  if (den <= 0) return '0.0000';
  const v = Math.floor((num * 10000 * 2 + den) / (2 * den));
  return `${Math.floor(v / 10000)}.${String(v % 10000).padStart(4, '0')}`;
}
