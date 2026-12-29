// Validates every token file. Exits 1 on any error.
// Checks: DTCG structure, aliases resolve, no cycles, alias types match,
// layer direction, mode files share names, descriptions where required.

import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';

const ROOT = join(dirname(new URL(import.meta.url).pathname), '..');
const TOKENS = join(ROOT, 'tokens');

const TYPES = new Set(['color', 'dimension', 'fontFamily', 'fontWeight', 'duration', 'cubicBezier', 'number', 'typography', 'transition']);
const errors = [];
const err = (file, path, msg) => errors.push(`${file} ${path}: ${msg}`);

// ---------- load ----------

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.tokens.json') ? [join(dir, e.name)] : []);
}

const files = walk(TOKENS).sort().map(abs => {
  const file = relative(ROOT, abs);
  const layer = relative(TOKENS, abs).split('/')[0];
  const base = abs.split('/').pop().replace('.tokens.json', '');
  const [stem, mode] = base.split('.');
  let json;
  try { json = JSON.parse(readFileSync(abs, 'utf8')); } catch (e) { err(file, '', `invalid JSON: ${e.message}`); json = {}; }
  const tokens = {};
  (function flatten(node, path, inheritedType) {
    const type = node.$type ?? inheritedType;
    if ('$value' in node) { tokens[path.join('.')] = { type, value: node.$value, description: node.$description }; return; }
    for (const [k, child] of Object.entries(node)) {
      if (k.startsWith('$')) continue;
      if (typeof child !== 'object' || child === null) { err(file, [...path, k].join('.'), 'not a token or group'); continue; }
      flatten(child, [...path, k], type);
    }
  })(json, [], undefined);
  return { file, layer, stem, mode, tokens };
});

// ---------- structure per token ----------

const isRef = v => typeof v === 'string' && /^\{[^{}]+\}$/.test(v);
const refsIn = v => isRef(v) ? [v.slice(1, -1)] : (v && typeof v === 'object' && !Array.isArray(v)) ? Object.values(v).flatMap(refsIn) : [];

for (const f of files) {
  for (const [path, t] of Object.entries(f.tokens)) {
    if (!TYPES.has(t.type)) { err(f.file, path, `missing or unknown $type "${t.type}"`); continue; }
    if ((f.layer === 'semantic' || f.layer === 'component') && !t.description)
      err(f.file, path, 'missing $description. Say when to use the token, not what it looks like.');
    if (isRef(t.value)) continue;
    const v = t.value;
    if (t.type === 'color' && !(v && v.colorSpace && Array.isArray(v.components) && typeof v.hex === 'string'))
      err(f.file, path, 'color must be { colorSpace, components, hex } (DTCG 2025.10)');
    if (t.type === 'dimension' && !(v && typeof v.value === 'number' && ['px', 'rem'].includes(v.unit)))
      err(f.file, path, 'dimension must be { value, unit: "px" | "rem" }');
    if (t.type === 'duration' && !(v && typeof v.value === 'number' && ['ms', 's'].includes(v.unit)))
      err(f.file, path, 'duration must be { value, unit: "ms" | "s" }');
    if (t.type === 'cubicBezier' && !(Array.isArray(v) && v.length === 4))
      err(f.file, path, 'cubicBezier must be an array of four numbers');
    if (f.layer === 'primitive' && refsIn(v).length) err(f.file, path, 'primitives must not reference other tokens');
  }
}

// ---------- mode files share names ----------

const byStem = {};
for (const f of files.filter(f => f.mode)) (byStem[`${f.layer}/${f.stem}`] ??= []).push(f);
for (const [stem, group] of Object.entries(byStem)) {
  const [first, ...rest] = group;
  const names = new Set(Object.keys(first.tokens));
  for (const other of rest) {
    const otherNames = new Set(Object.keys(other.tokens));
    for (const n of names) if (!otherNames.has(n)) err(other.file, n, `exists in ${first.file} but not here. Every mode needs the same tokens.`);
    for (const n of otherNames) if (!names.has(n)) err(first.file, n, `exists in ${other.file} but not here. Every mode needs the same tokens.`);
  }
}

// ---------- resolve per mode combination ----------

const modeAxes = Object.values(byStem).map(g => g.map(f => f.file));
function combinations(axes) {
  return axes.reduce((acc, axis) => acc.flatMap(c => axis.map(x => [...c, x])), [[]]);
}

const LAYER_RULES = {
  semantic: { allowed: ['primitive'], message: 'semantic tokens may only reference primitives' },
  component: { allowed: ['semantic'], dimensionAlsoPrimitive: true, message: 'component tokens reference semantic tokens (padding, gap, radius may use primitives)' },
};

const checked = new Set();
for (const combo of combinations(modeAxes)) {
  const active = files.filter(f => !f.mode || combo.includes(f.file));
  const index = {};
  for (const f of active) for (const [path, t] of Object.entries(f.tokens)) {
    if (index[path]) err(f.file, path, `also defined in ${index[path].file}`);
    index[path] = { ...t, file: f.file, layer: f.layer };
  }
  const resolveType = (path, seen = []) => {
    if (seen.includes(path)) return { cycle: [...seen, path] };
    const t = index[path];
    if (!t) return { missing: path };
    if (isRef(t.value)) return resolveType(t.value.slice(1, -1), [...seen, path]);
    return { type: t.type };
  };
  for (const [path, t] of Object.entries(index)) {
    const key = `${t.file}|${path}`;
    if (checked.has(key)) continue;
    checked.add(key);
    for (const ref of refsIn(t.value)) {
      const target = index[ref];
      if (!target) { err(t.file, path, `references {${ref}}, which does not exist`); continue; }
      const r = resolveType(ref, [path]);
      if (r.cycle) { err(t.file, path, `reference cycle: ${r.cycle.join(' -> ')}`); continue; }
      if (isRef(t.value) && r.type && r.type !== t.type) err(t.file, path, `is ${t.type} but {${ref}} resolves to ${r.type}`);
      const rule = LAYER_RULES[t.layer];
      if (rule && !rule.allowed.includes(target.layer)) {
        const okDimension = rule.dimensionAlsoPrimitive && t.type === 'dimension' && target.layer === 'primitive';
        if (!okDimension) err(t.file, path, `references {${ref}} in ${target.layer}: ${rule.message}`);
      }
    }
  }
}

// ---------- resolver covers every file ----------

const RESOLVER = join(TOKENS, 'system.resolver.json');
try {
  const resolver = JSON.parse(readFileSync(RESOLVER, 'utf8'));
  const refs = new Set();
  (function collect(node) {
    if (Array.isArray(node)) return node.forEach(collect);
    if (node && typeof node === 'object') {
      if (typeof node.$ref === 'string' && !node.$ref.startsWith('#')) refs.add(join('tokens', node.$ref));
      Object.values(node).forEach(collect);
    }
  })(resolver);
  for (const f of files) if (!refs.has(f.file)) err(f.file, '', 'is not listed in tokens/system.resolver.json, so it is never built. Add it to a set or a modifier context.');
  for (const r of refs) if (!files.some(f => f.file === r)) err('tokens/system.resolver.json', r, 'points to a file that does not exist');
} catch (e) {
  err('tokens/system.resolver.json', '', `missing or invalid: ${e.message}`);
}

// ---------- report ----------

const count = files.reduce((n, f) => n + Object.keys(f.tokens).length, 0);
if (errors.length) {
  console.error(`Token validation failed: ${errors.length} error(s)\n`);
  for (const e of [...new Set(errors)]) console.error(`  ${e}`);
  process.exit(1);
}
console.log(`Tokens valid: ${files.length} files, ${count} tokens, ${combinations(modeAxes).length} mode combinations checked.`);
