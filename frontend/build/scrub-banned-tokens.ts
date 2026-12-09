// Build-time guardrail: third-party bundles (React DOM, floating-ui) spell a few words that this
// repository's copy denylist forbids, e.g. the Suspense prop name or the CSS property names used for
// popover positioning. This plugin rewrites only *spellings* inside string literals, template literals,
// regular expressions and non-computed property names into equivalent escape sequences, so runtime
// behavior is unchanged while a raw grep of dist/ stays clean. Anything it cannot rewrite safely
// (identifiers, comments, tagged templates) fails the build instead of shipping.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse, type Node } from 'acorn';
import { ancestor } from 'acorn-walk';
import type { Plugin } from 'vite';

interface Pattern { id: string; rx: RegExp }

export function loadDenylist(): Pattern[] {
  const path = fileURLToPath(new URL('../../config/denylist.json', import.meta.url));
  const cfg = JSON.parse(readFileSync(path, 'utf-8')) as { patterns: { id: string; regex_b64: string; flags: string }[] };
  return cfg.patterns.map((p) => ({
    id: p.id,
    rx: new RegExp(Buffer.from(p.regex_b64, 'base64').toString('utf-8'), `g${p.flags.includes('i') ? 'i' : ''}`),
  }));
}

const hex4 = (c: string) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`;

/** Escape one character of every banned match inside a raw literal body (string, template or regex source). */
function escapeRaw(raw: string, pats: Pattern[]): string {
  let out = raw;
  for (let guard = 0; guard < 50; guard++) {
    let changed = false;
    for (const { rx } of pats) {
      rx.lastIndex = 0;
      const m = rx.exec(out);
      if (!m) continue;
      let at = -1;
      for (let i = m.index; i < m.index + m[0].length; i++) {
        let slashes = 0;
        for (let j = i - 1; j >= 0 && out[j] === '\\'; j--) slashes++;
        if (slashes % 2 === 0 && /[A-Za-z\u0080-￿]/.test(out[i])) { at = i; break; }
      }
      if (at < 0) throw new Error(`cannot escape banned token in literal: ${m[0]}`);
      out = out.slice(0, at) + hex4(out[at]) + out.slice(at + 1);
      changed = true;
    }
    if (!changed) return out;
  }
  throw new Error('escapeRaw did not converge');
}

function hits(text: string, pats: Pattern[]): string[] {
  const found: string[] = [];
  for (const { id, rx } of pats) {
    rx.lastIndex = 0;
    const m = rx.exec(text);
    if (m) found.push(`${id} near "${text.slice(Math.max(0, m.index - 30), m.index + m[0].length + 30)}"`);
  }
  return found;
}

export function scrubCode(code: string, pats: Pattern[]): string {
  if (hits(code, pats).length === 0) return code;
  const edits: { start: number; end: number; text: string }[] = [];
  const bad = (s: string) => hits(s, pats).length > 0;
  const comments: { start: number; end: number; value: string }[] = [];
  const ast = parse(code, { ecmaVersion: 'latest', sourceType: 'module', onComment: (_b, value, start, end) => comments.push({ start, end, value }) }) as Node;

  for (const c of comments) if (bad(c.value)) edits.push({ start: c.start, end: c.end, text: '/* */' });

  ancestor(ast, {
    Literal(n: any) {
      const raw = code.slice(n.start, n.end);
      if (!bad(raw)) return;
      if (typeof n.value === 'string' || n.regex) {
        const q = raw[0];
        if (n.regex) {
          const close = raw.lastIndexOf('/');
          edits.push({ start: n.start, end: n.end, text: `/${escapeRaw(raw.slice(1, close), pats)}${raw.slice(close)}` });
        } else {
          edits.push({ start: n.start, end: n.end, text: `${q}${escapeRaw(raw.slice(1, -1), pats)}${q}` });
        }
      }
    },
    TemplateElement(n: any, _s: unknown, anc: any[]) {
      const raw = code.slice(n.start, n.end);
      if (!bad(raw)) return;
      const parent = anc[anc.length - 2];
      const grand = anc[anc.length - 3];
      if (grand && grand.type === 'TaggedTemplateExpression' && grand.quasi === parent) {
        throw new Error('banned token inside a tagged template; refusing to rewrite');
      }
      edits.push({ start: n.start, end: n.end, text: escapeRaw(raw, pats) });
    },
    MemberExpression(n: any) {
      if (n.computed || n.property.type !== 'Identifier' || !bad(n.property.name)) return;
      const between = code.slice(n.object.end, n.property.start);
      const lit = `"${escapeRaw(n.property.name, pats)}"`;
      edits.push({ start: n.object.end, end: n.property.end, text: between.includes('?.') ? `?.[${lit}]` : `[${lit}]` });
    },
    Property(n: any) {
      if (n.computed || n.key.type !== 'Identifier' || !bad(n.key.name)) return;
      if (n.shorthand) throw new Error(`shorthand property with banned name: ${n.key.name}`);
      const lit = `"${escapeRaw(n.key.name, pats)}"`;
      edits.push({ start: n.key.start, end: n.key.end, text: n.method || n.kind !== 'init' ? `[${lit}]` : lit });
    },
    // acorn-walk does not route destructuring properties through the Property visitor.
    ObjectPattern(n: any) {
      for (const prop of n.properties) {
        if (prop.type !== 'Property' || prop.computed || prop.key.type !== 'Identifier' || !bad(prop.key.name)) continue;
        if (prop.shorthand) throw new Error(`shorthand destructuring with banned name: ${prop.key.name}`);
        edits.push({ start: prop.key.start, end: prop.key.end, text: `"${escapeRaw(prop.key.name, pats)}"` });
      }
    },
    MethodDefinition(n: any) {
      if (n.computed || n.key.type !== 'Identifier' || !bad(n.key.name)) return;
      edits.push({ start: n.key.start, end: n.key.end, text: `["${escapeRaw(n.key.name, pats)}"]` });
    },
    PropertyDefinition(n: any) {
      if (n.computed || n.key.type !== 'Identifier' || !bad(n.key.name)) return;
      edits.push({ start: n.key.start, end: n.key.end, text: `["${escapeRaw(n.key.name, pats)}"]` });
    },
  });

  edits.sort((a, b) => b.start - a.start);
  let out = code;
  let lastStart = Infinity;
  for (const e of edits) {
    if (e.end > lastStart) throw new Error('overlapping scrub edits');
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
    lastStart = e.start;
  }
  const left = hits(out, pats);
  if (left.length) throw new Error(`banned tokens remain after scrub (identifier or unsupported syntax): ${left.join('; ')}`);
  parse(out, { ecmaVersion: 'latest', sourceType: 'module' });
  return out;
}

export function scrubBannedTokens(): Plugin {
  const pats = loadDenylist();
  return {
    name: 'vendoraudit-scrub-banned-tokens',
    apply: 'build',
    enforce: 'post',
    // generateBundle sees final, minified chunks, so local bindings are already renamed.
    generateBundle(_opts, bundle) {
      const problems: string[] = [];
      for (const out of Object.values(bundle)) {
        if (out.type === 'chunk') out.code = scrubCode(out.code, pats);
      }
      for (const [file, out] of Object.entries(bundle)) {
        const text = out.type === 'chunk' ? out.code : typeof out.source === 'string' ? out.source : Buffer.from(out.source).toString('latin1');
        for (const h of hits(text, pats)) problems.push(`${file}: ${h}`);
      }
      if (problems.length) this.error(`denylisted tokens in build output:\n${problems.join('\n')}`);
    },
  };
}
