// Blocks hardcoded design values in components: colors, pixel sizes, durations, easings.
// Every message names a token with the same value, so an agent can fix it directly.
// Allowed: 0, 1px hairlines in tests, values inside comments, and lines ending in
// "// token-exempt: <reason>" (use sparingly; reviewers see every exemption).

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ROOT, loadTokens, resolve } from './lib/tokens.mjs';

const DIRS = (process.argv.slice(2).length ? process.argv.slice(2) : ['components']).map(d => join(ROOT, d));
const EXT = /\.(tsx?|jsx?|css|scss)$/;

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(join(dir, e.name)) : EXT.test(e.name) && !e.name.includes('.stories.') ? [join(dir, e.name)] : []);
}

// Value -> token suggestions. Semantic first (they carry the role), then primitives;
// another component's tokens are never suggested.
const index = loadTokens({ color: 'light', grid: 'desktop' });
const rank = { semantic: 0, primitive: 1 };
const suggestions = {};
for (const [path, t] of Object.entries(index)) {
  let key;
  try {
    const v = resolve(index, path);
    if (t.type === 'color') key = v.alpha !== undefined && v.alpha < 1 ? null : v.hex.toLowerCase();
    else if (t.type === 'dimension') key = `${v.value}${v.unit}`;
    else if (t.type === 'duration') key = `${v.value}${v.unit}`;
  } catch { continue; }
  if (!key || !(t.layer in rank)) continue;
  (suggestions[key] ??= []).push({ path, layer: t.layer });
}
for (const list of Object.values(suggestions)) list.sort((a, b) => rank[a.layer] - rank[b.layer] || a.path.localeCompare(b.path));
const suggest = key => {
  const list = suggestions[key.toLowerCase()];
  if (!list) return '';
  const best = list.filter(s => s.layer === list[0].layer).slice(0, 3).map(s => s.path);
  return ` with the right role, e.g. ${best.join(', ')}`;
};

const RULES = [
  { re: /#[0-9a-fA-F]{3,8}\b/g, kind: 'color', key: m => (m.length === 4 ? '#' + [...m.slice(1)].map(c => c + c).join('') : m) },
  { re: /\b(?:rgba?|hsla?|oklch|oklab)\([^)]*\)/g, kind: 'color', key: () => '' },
  { re: /(?<![\w-])(?!0px)\d+(?:\.\d+)?px\b/g, kind: 'size', key: m => m },
  { re: /(?<![\w-])\d+(?:\.\d+)?m?s\b(?=[\s;,'")])/g, kind: 'duration', key: m => m },
  { re: /cubic-bezier\([^)]*\)/g, kind: 'easing', key: () => '' },
];

const problems = [];
for (const file of DIRS.flatMap(walk)) {
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (/token-exempt:/.test(line)) return;
    const code = line.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
    for (const rule of RULES) {
      for (const m of code.matchAll(rule.re)) {
        const hint = suggest(rule.key(m[0]));
        problems.push(`${relative(ROOT, file)}:${i + 1}  Hardcoded ${rule.kind} "${m[0]}". Use a token${hint || ' (see docs/tokens.md)'}.`);
      }
    }
  });
}

if (problems.length) {
  console.error(`Hardcoded values found: ${problems.length}\n`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`No hardcoded values in ${DIRS.map(d => relative(ROOT, d)).join(', ')}.`);
