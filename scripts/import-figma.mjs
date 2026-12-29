// One-way import: Figma variable export (JSON) -> DTCG 2025.10 token files.
// Deterministic: same export in, byte-identical files out.
// Usage: node scripts/import-figma.mjs <figma-export.json>
//
// Code is the source of truth. Run this only to bootstrap tokens from Figma,
// or as part of a reviewed Figma-to-repo pull request.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(new URL(import.meta.url).pathname), '..');
const config = JSON.parse(readFileSync(join(ROOT, 'ds.config.json'), 'utf8'));
const exportFile = process.argv[2];
if (!exportFile) {
  console.error('Usage: node scripts/import-figma.mjs <figma-export.json>');
  process.exit(1);
}
const { vars } = JSON.parse(readFileSync(exportFile, 'utf8'));

// ---------- type and value rules ----------

const DIMENSION = new Set(['spacing', 'radius', 'border-width', 'size', 'breakpoint', 'container', 'font-size', 'line-height', 'letter-spacing']);

function tokenType(name, figmaType) {
  const [first, second] = name.split('/');
  if (figmaType === 'COLOR') return 'color';
  if (first === 'columns' || (first === 'grid' && second === 'columns')) return 'number';
  if (first === 'font-family') return 'fontFamily';
  if (first === 'font-weight') return 'fontWeight';
  if (first === 'duration' || (first === 'motion' && second === 'duration')) return 'duration';
  if (first === 'easing' || (first === 'motion' && second === 'easing')) return 'cubicBezier';
  if (DIMENSION.has(first) || first === 'grid') return 'dimension';
  if (figmaType === 'FLOAT') return 'dimension'; // component sizes, padding, radius, offsets
  throw new Error(`No DTCG type rule for ${name} (${figmaType})`);
}

const round = (n, d = 4) => Number(n.toFixed(d));
const hex2 = n => Math.round(n * 255).toString(16).padStart(2, '0').toUpperCase();

function tokenValue(v, type, name) {
  if (v.alias) return `{${v.alias.split('/').join('.')}}`;
  if (type === 'color') {
    const [r, g, b, a] = v.color;
    const out = { colorSpace: 'srgb', components: [round(r), round(g), round(b)] };
    if (a < 1) out.alpha = round(a);
    out.hex = `#${hex2(r)}${hex2(g)}${hex2(b)}`;
    return out;
  }
  if (type === 'dimension') return { value: v.raw, unit: 'px' };
  if (type === 'duration') return { value: v.raw, unit: 'ms' };
  if (type === 'cubicBezier') {
    const m = String(v.raw).match(/cubic-bezier\(([^)]+)\)/);
    if (!m) throw new Error(`Bad easing value for ${name}: ${v.raw}`);
    return m[1].split(',').map(s => Number(s.trim()));
  }
  if (type === 'fontFamily') return config.typography.fontFamily;
  if (type === 'fontWeight' || type === 'number') return v.raw;
  throw new Error(`No value rule for ${name}`);
}

// ---------- file routing ----------

const PRIMITIVE_FILES = {
  color: 'primitive/color',
  spacing: 'primitive/dimension', radius: 'primitive/dimension', 'border-width': 'primitive/dimension', size: 'primitive/dimension',
  breakpoint: 'primitive/layout', columns: 'primitive/layout', container: 'primitive/layout',
  'font-family': 'primitive/typography', 'font-weight': 'primitive/typography', 'font-size': 'primitive/typography',
  'line-height': 'primitive/typography', 'letter-spacing': 'primitive/typography',
  duration: 'primitive/motion', easing: 'primitive/motion',
};

// ---------- descriptions (judgment, written by hand) ----------

const STATUS = {
  danger: 'an error or a destructive action',
  warning: 'a warning that needs attention',
  success: 'a completed or successful result',
  info: 'neutral information',
};

const SEMANTIC_DESCRIPTIONS = {
  'color/surface/accent-hover': 'Primary action on hover. Darker in both modes so white text keeps AA.',
  'color/surface/accent-pressed': 'Primary action while pressed.',
  'color/surface/disabled': 'Background of a disabled control.',
  'color/border/disabled': 'Border of a disabled control.',
  'border-width/default': 'Default border width for controls and containers.',
  'border-width/focus': 'Width of the focus ring.',
  'grid/columns': 'Number of layout columns for page templates. Components never count columns.',
  'grid/gutter': 'Space between layout columns. Matches the body line height on desktop.',
  'grid/margin': 'Space between the page edge and content. Always at least the gutter.',
  'grid/max-width': 'Maximum content width.',
  'size/icon/sm': 'Icon in a small button or inline with text.',
  'size/icon/md': 'Default icon size.',
  'size/icon/lg': 'Icon in a large button or in navigation.',
};
for (const [s, meaning] of Object.entries(STATUS)) {
  SEMANTIC_DESCRIPTIONS[`color/text/${s}`] = `Text that signals ${meaning}, e.g. a message below a field.`;
  SEMANTIC_DESCRIPTIONS[`color/surface/${s}-subtle`] = `Background of a notice or banner that signals ${meaning}.`;
  SEMANTIC_DESCRIPTIONS[`color/surface/${s}`] = `Filled badge or indicator that signals ${meaning}. Pair with text/on-${s}.`;
  SEMANTIC_DESCRIPTIONS[`color/text/on-${s}`] = `Text on surface/${s}.`;
  SEMANTIC_DESCRIPTIONS[`color/border/${s}`] = `Border that signals ${meaning}, e.g. a field with an error.`;
}

function componentDescription(name) {
  const p = name.split('/');
  const [comp] = p;
  const states = ['default', 'hover', 'pressed', 'disabled', 'focus', 'invalid'];
  if (p.length === 4) return `${cap(p[3])} of the ${p[1]} ${comp} in the ${p[2]} state.`;
  if (p.length === 3 && states.includes(p[1])) return `${cap(p[2])} of the ${comp} in the ${p[1]} state.`;
  if (p.length === 3 && ['sm', 'md', 'lg'].includes(p[1])) return `${cap(p[2])} of the ${p[1]} ${comp}.`;
  const fixed = {
    'button/radius': 'Corner radius of all buttons. Change this alias to change every button.',
    'button/border-width': 'Border width of buttons that have a border.',
    'button/gap': 'Space between icon and label.',
    'input/radius': 'Corner radius of inputs.',
    'input/border-width': 'Border width of inputs at rest.',
    'input/height': 'Height of inputs. Matches the md button so they align side by side.',
    'input/padding-x': 'Horizontal padding inside inputs.',
  };
  if (fixed[name]) return fixed[name];
  throw new Error(`No description rule for ${name}`);
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, ' ');

// ---------- build trees ----------

const files = {};
function put(file, name, token) {
  files[file] ??= {};
  let node = files[file];
  const parts = name.split('/');
  for (const part of parts.slice(0, -1)) node = node[part] ??= {};
  node[parts.at(-1)] = token;
}

const typographyRoles = {};
const assertSameAcrossModes = (v) => {
  const vals = Object.values(v.v).map(x => JSON.stringify(x));
  if (new Set(vals).size !== 1) throw new Error(`${v.n} differs across modes; route it to per-mode files`);
};

for (const v of vars) {
  const type = v.c === 'Device' && v.n.startsWith('typography/') ? null : tokenType(v.n, v.t);
  if (v.c === 'Primitives') {
    const file = PRIMITIVE_FILES[v.n.split('/')[0]];
    if (!file) throw new Error(`No primitive file for ${v.n}`);
    put(file, v.n, { $type: type, $value: tokenValue(v.v.Value, type, v.n) });
  } else if (v.c === 'Theme') {
    const description = v.d || SEMANTIC_DESCRIPTIONS[v.n];
    if (!description) throw new Error(`Missing description for ${v.n}`);
    for (const mode of ['Light', 'Dark']) {
      put(`semantic/color.${mode.toLowerCase()}`, v.n, { $type: type, $value: tokenValue(v.v[mode], type, v.n), $description: description });
    }
  } else if (v.c === 'Device') {
    if (v.n.startsWith('typography/')) {
      // Figma stores typography as five single variables per role; code stores one composite.
      assertSameAcrossModes(v);
      const parts = v.n.split('/');
      const prop = parts.pop();
      const role = parts.slice(1).join('/');
      typographyRoles[role] ??= {};
      typographyRoles[role][prop] = tokenValue(v.v.Desktop, null, v.n);
      continue;
    }
    const description = v.d || SEMANTIC_DESCRIPTIONS[v.n];
    if (!description) throw new Error(`Missing description for ${v.n}`);
    if (v.n.startsWith('grid/')) {
      for (const mode of ['Desktop', 'Tablet', 'Mobile']) {
        put(`semantic/grid.${mode.toLowerCase()}`, v.n, { $type: type, $value: tokenValue(v.v[mode], type, v.n), $description: description });
      }
    } else {
      assertSameAcrossModes(v);
      put('semantic/base', v.n, { $type: type, $value: tokenValue(v.v.Desktop, type, v.n), $description: description });
    }
  } else if (v.c === 'Component') {
    put(`component/${v.n.split('/')[0]}`, v.n, { $type: type, $value: tokenValue(v.v.Default, type, v.n), $description: componentDescription(v.n) });
  } else {
    throw new Error(`Unknown collection ${v.c}`);
  }
}

// Typography composites (code-owned shape, values from Figma)
const ROLE_DESCRIPTIONS = config.typography.roles;
const FIELD = { 'font-family': 'fontFamily', 'font-weight': 'fontWeight', 'font-size': 'fontSize', 'line-height': 'lineHeight', 'letter-spacing': 'letterSpacing' };
for (const role of Object.keys(typographyRoles).sort()) {
  const value = {};
  for (const [prop, key] of Object.entries(FIELD)) value[key] = typographyRoles[role][prop];
  if (!ROLE_DESCRIPTIONS[role]) throw new Error(`Missing description for typography role ${role}`);
  put('semantic/typography', `typography/${role}`, { $type: 'typography', $value: value, $description: ROLE_DESCRIPTIONS[role] });
}

// Transitions: code-only, Figma cannot store them
for (const [name, t] of Object.entries(config.motion.transitions)) {
  put('semantic/motion', `motion/transition/${name}`, {
    $type: 'transition',
    $value: { duration: `{${t.duration}}`, delay: `{${t.delay}}`, timingFunction: `{${t.easing}}` },
    $description: t.description,
  });
}

// ---------- hoist $type to groups, sort, write ----------

function hoist(node) {
  // returns the single $type of all tokens under node, or null
  if ('$value' in node) return node.$type;
  const types = new Set();
  for (const k of Object.keys(node)) {
    if (k.startsWith('$')) continue;
    types.add(hoist(node[k]));
  }
  if (types.size === 1 && !types.has(null)) {
    const t = [...types][0];
    strip(node);
    node.$type = t;
    return t;
  }
  return null;
}
function strip(node) {
  for (const k of Object.keys(node)) {
    if (k.startsWith('$')) continue;
    const child = node[k];
    if ('$value' in child) delete child.$type;
    else { delete child.$type; strip(child); }
  }
}
function sortKeys(node) {
  if (Array.isArray(node) || typeof node !== 'object' || node === null) return node;
  const meta = Object.keys(node).filter(k => k.startsWith('$'));
  const order = ['$type', '$value', '$description'];
  meta.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const rest = Object.keys(node).filter(k => !k.startsWith('$')).sort((a, b) => {
    const na = Number(a), nb = Number(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
    return a.localeCompare(b);
  });
  const out = {};
  for (const k of [...meta, ...rest]) out[k] = sortKeys(node[k]);
  return out;
}

const written = [];
for (const file of Object.keys(files).sort()) {
  const tree = files[file];
  for (const top of Object.keys(tree)) hoist(tree[top]);
  const path = join(ROOT, 'tokens', `${file}.tokens.json`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(sortKeys(tree), null, 2) + '\n');
  written.push(`tokens/${file}.tokens.json`);
}
console.log(`Wrote ${written.length} files:\n  ${written.join('\n  ')}`);
