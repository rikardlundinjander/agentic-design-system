// Shared core for syncing DTCG token files with Figma variables.
// Pure functions, no Node or Figma APIs, so the same code runs in scripts,
// tests and the Figma plugin. Deterministic: same input, same output.
//
// Figma variables are described in a plain shape:
//   { c: collection, n: 'color/text/primary', t: 'COLOR' | 'FLOAT' | 'STRING',
//     d: description, v: { [modeName]: { alias } | { color: [r,g,b,a] } | { raw } } }

// ---------- names ----------

export const toPath = name => name.split('/').join('.');
export const toName = path => path.split('.').join('/');
const isRef = v => typeof v === 'string' && /^\{[^{}]+\}$/.test(v);
const refPath = v => v.slice(1, -1);

// ---------- routing: which file and mode a Figma variable belongs to ----------

const PRIMITIVE_FILES = {
  color: 'primitive/color',
  spacing: 'primitive/dimension', radius: 'primitive/dimension', 'border-width': 'primitive/dimension', size: 'primitive/dimension',
  breakpoint: 'primitive/layout', columns: 'primitive/layout', container: 'primitive/layout',
  'font-family': 'primitive/typography', 'font-weight': 'primitive/typography', 'font-size': 'primitive/typography',
  'line-height': 'primitive/typography', 'letter-spacing': 'primitive/typography',
  duration: 'primitive/motion', easing: 'primitive/motion',
};
export const COLLECTIONS = {
  Primitives: ['Value'],
  Theme: ['Light', 'Dark'],
  Device: ['Desktop', 'Tablet', 'Mobile'],
  Component: ['Default'],
};
// Files Figma never writes: transitions cannot be stored in Figma.
export const CODE_OWNED_FILES = ['semantic/motion'];
const TYPO_PROPS = { 'font-family': 'fontFamily', 'font-weight': 'fontWeight', 'font-size': 'fontSize', 'line-height': 'lineHeight', 'letter-spacing': 'letterSpacing' };

// Returns [{ file, mode }] for a Figma variable, or [] when it is not synced.
export function routeVar(c, n) {
  const first = n.split('/')[0];
  if (c === 'Primitives') return PRIMITIVE_FILES[first] ? [{ file: PRIMITIVE_FILES[first], mode: 'Value' }] : [];
  if (c === 'Theme') return [{ file: 'semantic/color.light', mode: 'Light' }, { file: 'semantic/color.dark', mode: 'Dark' }];
  if (c === 'Device') {
    if (first === 'typography') return []; // handled as composites
    if (first === 'grid') return COLLECTIONS.Device.map(m => ({ file: `semantic/grid.${m.toLowerCase()}`, mode: m }));
    return [{ file: 'semantic/base', mode: 'Desktop' }];
  }
  if (c === 'Component') return [{ file: `component/${first}`, mode: 'Default' }];
  return [];
}

// Where a token in a file lives in Figma: { collection, modes }
export function routeToken(file) {
  if (file.startsWith('primitive/')) return { c: 'Primitives', modes: ['Value'] };
  if (file === 'semantic/color.light') return { c: 'Theme', modes: ['Light'] };
  if (file === 'semantic/color.dark') return { c: 'Theme', modes: ['Dark'] };
  if (file === 'semantic/base') return { c: 'Device', modes: COLLECTIONS.Device };
  const grid = file.match(/^semantic\/grid\.(\w+)$/);
  if (grid) return { c: 'Device', modes: [grid[1][0].toUpperCase() + grid[1].slice(1)] };
  if (file.startsWith('component/')) return { c: 'Component', modes: ['Default'] };
  return null; // typography and motion are handled separately
}

// ---------- types ----------

const DIMENSION = new Set(['spacing', 'radius', 'border-width', 'size', 'breakpoint', 'container', 'font-size', 'line-height', 'letter-spacing']);

export function dtcgType(name, figmaType) {
  const [first, second] = name.split('/');
  if (figmaType === 'COLOR') return 'color';
  if (first === 'columns' || (first === 'grid' && second === 'columns')) return 'number';
  if (first === 'font-family') return 'fontFamily';
  if (first === 'font-weight') return 'fontWeight';
  if (first === 'duration' || (first === 'motion' && second === 'duration')) return 'duration';
  if (first === 'easing' || (first === 'motion' && second === 'easing')) return 'cubicBezier';
  if (DIMENSION.has(first) || first === 'grid' || figmaType === 'FLOAT') return 'dimension';
  throw new Error(`No DTCG type rule for ${name} (${figmaType})`);
}

export const figmaType = type =>
  type === 'color' ? 'COLOR' : type === 'fontFamily' || type === 'cubicBezier' ? 'STRING' : 'FLOAT';

// ---------- values ----------

const round = (n, d = 4) => Number(n.toFixed(d));
const hex2 = n => Math.round(n * 255).toString(16).padStart(2, '0').toUpperCase();

export function toDtcgValue(v, type, previous) {
  if (v.alias) return `{${toPath(v.alias)}}`;
  if (type === 'color') {
    const [r, g, b, a] = v.color;
    const out = { colorSpace: 'srgb', components: [round(r), round(g), round(b)] };
    if (a < 1) out.alpha = round(a);
    out.hex = `#${hex2(r)}${hex2(g)}${hex2(b)}`;
    return out;
  }
  if (type === 'dimension') return { value: round(v.raw), unit: 'px' };
  if (type === 'duration') return { value: round(v.raw), unit: 'ms' };
  if (type === 'cubicBezier') {
    const m = String(v.raw).match(/cubic-bezier\(([^)]+)\)/);
    if (!m) throw new Error(`Bad easing value: ${v.raw}`);
    return m[1].split(',').map(s => Number(s.trim()));
  }
  if (type === 'fontFamily') {
    // Figma holds one family; code keeps its fallback stack.
    const rest = Array.isArray(previous) ? previous.slice(1) : ['system-ui', 'sans-serif'];
    return [v.raw, ...rest.filter(f => f !== v.raw)];
  }
  return v.raw; // fontWeight, number
}

export function toFigmaValue(value, type) {
  if (isRef(value)) return { alias: toName(refPath(value)) };
  if (type === 'color') return { color: [...value.components, value.alpha ?? 1] };
  if (type === 'dimension' || type === 'duration') return { raw: value.value };
  if (type === 'cubicBezier') return { raw: `cubic-bezier(${value.join(', ')})` };
  if (type === 'fontFamily') return { raw: Array.isArray(value) ? value[0] : value };
  return { raw: value };
}

// Comparable key for a Figma value, tolerant of float noise.
export function valueKey(v) {
  if (!v) return 'none';
  if (v.alias) return `alias:${v.alias}`;
  if (v.color) return `color:${v.color.slice(0, 3).map(x => Math.round(x * 255)).join(',')},${round(v.color[3] ?? 1, 2)}`;
  return `raw:${typeof v.raw === 'number' ? round(v.raw, 4) : v.raw}`;
}

// ---------- scopes for new Figma variables ----------

const BG = ['FRAME_FILL', 'SHAPE_FILL'], TX = ['TEXT_FILL', 'SHAPE_FILL'], BD = ['STROKE_COLOR'];
export function scopesFor(c, n) {
  const p = n.split('/'), first = p[0], last = p[p.length - 1];
  if (c === 'Primitives') return first === 'spacing' ? ['GAP', 'WIDTH_HEIGHT'] : [];
  if (c === 'Theme') return ['canvas', 'surface'].includes(p[1]) || p[1] === 'overlay' ? BG : p[1] === 'text' ? TX : p[1] === 'border' ? BD : [];
  if (c === 'Device') {
    if (first === 'typography') return [{ 'font-family': 'FONT_FAMILY', 'font-weight': 'FONT_WEIGHT', 'font-size': 'FONT_SIZE', 'line-height': 'LINE_HEIGHT', 'letter-spacing': 'LETTER_SPACING' }[last]];
    if (first === 'radius') return ['CORNER_RADIUS'];
    if (first === 'border-width') return ['STROKE_FLOAT'];
    if (first === 'size' || (first === 'grid' && last === 'max-width')) return ['WIDTH_HEIGHT'];
    if (first === 'grid' && (last === 'gutter' || last === 'margin')) return ['GAP'];
    return [];
  }
  if (c === 'Component') {
    if (last === 'background') return BG;
    if (last === 'border') return BD;
    if (['text', 'placeholder', 'label', 'description', 'title', 'message'].includes(last)) return TX;
    if (last === 'radius') return ['CORNER_RADIUS'];
    if (last === 'border-width') return ['STROKE_FLOAT'];
    if (last === 'height') return ['WIDTH_HEIGHT'];
    if (/padding|gap|offset/.test(last)) return ['GAP'];
  }
  return [];
}
export const codeSyntax = n => `var(--${n.split('/').join('-')})`;

// Canonical form for comparing DTCG values: sorted keys, numbers rounded.
export function canonical(v) {
  if (typeof v === 'number') return round(v, 4);
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical(v[k])]));
  return v;
}
export const sameValue = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

// ---------- token files: parse and serialize ----------

// files: { 'primitive/color': jsonObject, ... } -> { file: { path: { type, value, description } } }
export function flattenFiles(files) {
  const out = {};
  for (const [file, json] of Object.entries(files)) {
    const tokens = {};
    (function walk(node, path, inherited) {
      const type = node.$type ?? inherited;
      if ('$value' in node) { tokens[path.join('.')] = { type, value: node.$value, description: node.$description }; return; }
      for (const [k, child] of Object.entries(node)) if (!k.startsWith('$') && child && typeof child === 'object') walk(child, [...path, k], type);
    })(json, [], undefined);
    out[file] = tokens;
  }
  return out;
}

const META_ORDER = ['$type', '$value', '$description'];
function sortKeys(node) {
  if (Array.isArray(node) || typeof node !== 'object' || node === null) return node;
  const keys = Object.keys(node);
  const meta = keys.filter(k => k.startsWith('$')).sort((a, b) => META_ORDER.indexOf(a) - META_ORDER.indexOf(b));
  const rest = keys.filter(k => !k.startsWith('$')).sort((a, b) => {
    const na = Number(a), nb = Number(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
    return a.localeCompare(b);
  });
  const out = {};
  for (const k of [...meta, ...rest]) out[k] = sortKeys(node[k]);
  return out;
}
function hoist(node) {
  if ('$value' in node) return node.$type;
  const types = new Set(Object.keys(node).filter(k => !k.startsWith('$')).map(k => hoist(node[k])));
  if (types.size === 1 && !types.has(undefined) && !types.has(null)) {
    const t = [...types][0];
    (function strip(n) {
      for (const k of Object.keys(n)) {
        if (k.startsWith('$')) continue;
        delete n[k].$type;
        if (!('$value' in n[k])) strip(n[k]);
      }
    })(node);
    node.$type = t;
    return t;
  }
  return null;
}

// { path: { type, value, description } } -> formatted JSON string
export function serializeFile(tokens) {
  const tree = {};
  for (const path of Object.keys(tokens)) {
    const t = tokens[path];
    const parts = path.split('.');
    let node = tree;
    for (const part of parts.slice(0, -1)) node = node[part] ??= {};
    const leaf = { $type: t.type, $value: t.value };
    if (t.description) leaf.$description = t.description;
    node[parts[parts.length - 1]] = leaf;
  }
  for (const top of Object.keys(tree)) hoist(tree[top]);
  return JSON.stringify(sortKeys(tree), null, 2) + '\n';
}

// ---------- repo -> Figma: the variables Figma should have ----------

export function figmaFromTokens(flat) {
  const vars = {}; // key c|n
  const get = (c, n, t, d) => (vars[`${c}|${n}`] ??= { c, n, t, d: d || '', v: {} });
  for (const [file, tokens] of Object.entries(flat)) {
    if (CODE_OWNED_FILES.includes(file)) continue;
    if (file === 'semantic/typography') {
      for (const [path, tok] of Object.entries(tokens)) {
        const role = toName(path.replace(/^typography\./, ''));
        for (const [prop, key] of Object.entries(TYPO_PROPS)) {
          const val = tok.value[key];
          const name = `typography/${role}/${prop}`;
          const ft = prop === 'font-family' ? 'STRING' : 'FLOAT';
          const v = get('Device', name, ft, '');
          for (const m of COLLECTIONS.Device) v.v[m] = isRef(val) ? { alias: toName(refPath(val)) } : { raw: val };
        }
      }
      continue;
    }
    const route = routeToken(file);
    if (!route) continue;
    for (const [path, tok] of Object.entries(tokens)) {
      if (tok.type === 'transition' || tok.type === 'typography') continue; // Figma cannot store these
      const v = get(route.c, toName(path), figmaType(tok.type), tok.description);
      for (const m of route.modes) v.v[m] = toFigmaValue(tok.value, tok.type);
    }
  }
  return Object.values(vars).sort((a, b) => `${a.c}|${a.n}`.localeCompare(`${b.c}|${b.n}`));
}

// Diff desired (from repo) against actual (in Figma). renames: [{from, to}] as token paths.
export function diffFigma(desired, actual, renames = []) {
  const key = v => `${v.c}|${v.n}`;
  const actualByKey = Object.fromEntries(actual.map(v => [key(v), v]));
  const renameTo = Object.fromEntries(renames.map(r => [toName(r.to), toName(r.from)]));
  const create = [], update = [], rename = [], unchanged = [];
  const seen = new Set();
  for (const want of desired) {
    let have = actualByKey[key(want)];
    if (!have && renameTo[want.n]) {
      const old = actualByKey[`${want.c}|${renameTo[want.n]}`];
      if (old) { rename.push({ c: want.c, from: old.n, to: want.n }); have = old; }
    }
    if (!have) { create.push(want); continue; }
    seen.add(key(have));
    const changes = [];
    if (have.t !== want.t) changes.push({ what: 'type', from: have.t, to: want.t });
    for (const m of Object.keys(want.v)) {
      if (valueKey(have.v[m]) !== valueKey(want.v[m])) changes.push({ what: 'value', mode: m, from: have.v[m], to: want.v[m] });
    }
    if (want.d && (have.d || '') !== want.d) changes.push({ what: 'description', from: have.d, to: want.d });
    if (changes.length) update.push({ c: want.c, n: want.n, from: have.n, changes, want });
    else unchanged.push(want.n);
  }
  const onlyInFigma = actual.filter(v => !seen.has(key(v)) && !desired.some(d => key(d) === key(v))).map(v => `${v.c}/${v.n}`);
  return { create, update, rename, onlyInFigma, unchanged: unchanged.length };
}

// ---------- Figma -> repo: merge Figma values into the repo files ----------

// Returns { files: { file: string }, changes: [...], warnings: [...] }
export function tokensFromFigma(actual, flat) {
  const next = JSON.parse(JSON.stringify(flat));
  const changes = [], warnings = [];
  const typo = {};
  for (const v of actual) {
    if (v.c === 'Device' && v.n.startsWith('typography/')) {
      const parts = v.n.split('/');
      const prop = parts.pop();
      const role = parts.slice(1).join('.');
      (typo[role] ??= {})[TYPO_PROPS[prop]] = v.v.Desktop;
      continue;
    }
    for (const { file, mode } of routeVar(v.c, v.n)) {
      if (CODE_OWNED_FILES.includes(file)) continue;
      const type = dtcgType(v.n, v.t);
      const path = toPath(v.n);
      const tokens = (next[file] ??= {});
      const existing = tokens[path];
      const value = toDtcgValue(v.v[mode], type, existing?.value);
      if (!existing) {
        const needsDescription = file.startsWith('semantic/') || file.startsWith('component/');
        if (needsDescription && !v.d) warnings.push(`${v.c}/${v.n} is new and has no description in Figma. Add one: checks require it.`);
        tokens[path] = { type, value, description: v.d || undefined };
        changes.push({ kind: 'new', file, path });
      } else if (!sameValue(existing.value, value)) {
        changes.push({ kind: 'value', file, path, from: existing.value, to: value });
        existing.value = value;
      }
    }
  }
  const typoFile = (next['semantic/typography'] ??= {});
  for (const role of Object.keys(typo).sort()) {
    const path = `typography.${role}`;
    const value = {};
    for (const key of Object.values(TYPO_PROPS)) {
      const fv = typo[role][key];
      if (!fv) { warnings.push(`typography/${role} is missing ${key} in Figma`); continue; }
      value[key] = fv.alias ? `{${toPath(fv.alias)}}` : fv.raw;
    }
    const existing = typoFile[path];
    if (!existing) {
      warnings.push(`typography/${role} is new. Add a description in tokens/semantic/typography.tokens.json.`);
      typoFile[path] = { type: 'typography', value };
      changes.push({ kind: 'new', file: 'semantic/typography', path });
    } else if (!sameValue(existing.value, value)) {
      changes.push({ kind: 'value', file: 'semantic/typography', path, from: existing.value, to: value });
      existing.value = value;
    }
  }
  // Tokens in the repo that Figma does not have are kept, and reported.
  const inFigma = new Set();
  for (const v of actual) for (const { file } of routeVar(v.c, v.n)) inFigma.add(`${file}|${toPath(v.n)}`);
  for (const [file, tokens] of Object.entries(flat)) {
    if (!routeToken(file)) continue;
    for (const [path, tok] of Object.entries(tokens)) {
      if (tok.type === 'transition') continue;
      if (!inFigma.has(`${file}|${path}`)) warnings.push(`${file}: ${path} is in the repo but not in Figma. Kept; delete or rename it in the repo if intended.`);
    }
  }
  const files = {};
  for (const [file, tokens] of Object.entries(next)) files[file] = serializeFile(tokens);
  return { files, changes, warnings };
}
