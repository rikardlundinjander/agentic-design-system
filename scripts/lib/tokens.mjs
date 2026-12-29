// Shared loader: reads token files for one mode combination and resolves aliases.

import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';

export const ROOT = join(dirname(new URL(import.meta.url).pathname), '..', '..');
const TOKENS = join(ROOT, 'tokens');

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.tokens.json') ? [join(dir, e.name)] : []);
}

// modes: e.g. { color: 'light', grid: 'desktop' }
export function loadTokens(modes = { color: 'light', grid: 'desktop' }) {
  const index = {};
  for (const abs of walk(TOKENS)) {
    const base = abs.split('/').pop().replace('.tokens.json', '');
    const [stem, mode] = base.split('.');
    if (mode && modes[stem] !== mode) continue;
    const layer = relative(TOKENS, abs).split('/')[0];
    const json = JSON.parse(readFileSync(abs, 'utf8'));
    (function flatten(node, path, type) {
      const t = node.$type ?? type;
      if ('$value' in node) { index[path.join('.')] = { type: t, value: node.$value, layer, file: relative(ROOT, abs) }; return; }
      for (const [k, child] of Object.entries(node)) if (!k.startsWith('$')) flatten(child, [...path, k], t);
    })(json, [], undefined);
  }
  return index;
}

export function resolve(index, path, seen = []) {
  if (seen.includes(path)) throw new Error(`Reference cycle: ${[...seen, path].join(' -> ')}`);
  const t = index[path];
  if (!t) throw new Error(`Unknown token ${path}`);
  if (typeof t.value === 'string' && /^\{[^{}]+\}$/.test(t.value)) return resolve(index, t.value.slice(1, -1), [...seen, path]);
  return t.value;
}

export function colorToRgba(v) {
  const [r, g, b] = v.components;
  return { r, g, b, a: v.alpha ?? 1 };
}
