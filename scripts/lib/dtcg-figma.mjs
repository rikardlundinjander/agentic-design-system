// Shared core for syncing DTCG token files with Figma variables.
// Pure functions, no Node or Figma APIs, so the same code runs in scripts,
// tests and the Figma plugin. Deterministic: same input, same output.
//
// The structure (which Figma collection and mode goes to which file) comes from
// the `sync` section of ds.config.json. See figma-plugin/README.md.
//
// Figma variables are described in a plain shape:
//   { c: collection, n: 'color/text/primary', t: 'COLOR' | 'FLOAT' | 'STRING',
//     d: description, s: scopes, v: { [modeName]: { alias } | { color: [r,g,b,a] } | { raw } } }

// ---------- names ----------

export const toPath = name => name.split('/').join('.');
export const toName = path => path.split('.').join('/');
const isRef = v => typeof v === 'string' && /^\{[^{}]+\}$/.test(v);
const refPath = v => v.slice(1, -1);
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tokens';

const TYPO_PROPS = { 'font-family': 'fontFamily', 'font-weight': 'fontWeight', 'font-size': 'fontSize', 'line-height': 'lineHeight', 'letter-spacing': 'letterSpacing' };

// ---------- routing from the sync config ----------
//
// sync = {
//   collections: { [name]: { modes: [..], rules: [rule, ...] } },   // rules: first match wins
//   codeOwned: [file, ...]                                            // files Figma never writes
// }
// rule = { match: '*' | 'color' | 'spacing|radius', and one of:
//          file: 'component/{1}'           one file; {1} is the first name segment.
//                                          With several modes the value must be the same in all.
//          perMode: { Light: 'file', ... } one file per mode
//          composite: 'typography', file   five variables per role become one typography token }

const matches = (rule, name) => rule.match === '*' || rule.match.split('|').includes(name.split('/')[0]);
const fill = (template, name) => template.replace('{1}', name.split('/')[0]);

function ruleFor(sync, c, n) {
  const col = sync.collections[c];
  if (!col) return null;
  return col.rules.find(r => matches(r, n)) || null;
}

// Figma variable -> [{ file, mode }] (empty when not synced). Composite rules return [{ composite, file }].
export function routeVar(sync, c, n) {
  const rule = ruleFor(sync, c, n);
  if (!rule) return [];
  const modes = sync.collections[c].modes;
  if (rule.composite) return [{ composite: rule.composite, file: rule.file }];
  if (rule.perMode) return modes.filter(m => rule.perMode[m]).map(m => ({ file: rule.perMode[m], mode: m }));
  return [{ file: fill(rule.file, n), mode: modes[0] }];
}

// File -> { c, modes, composite?, rule } (null when the file is not synced).
export function routeFile(sync, file) {
  for (const [c, col] of Object.entries(sync.collections)) {
    for (const rule of col.rules) {
      if (rule.composite && rule.file === file) return { c, modes: col.modes, composite: rule.composite, rule };
      if (rule.perMode) {
        const mode = Object.keys(rule.perMode).find(m => rule.perMode[m] === file);
        if (mode) return { c, modes: [mode], rule };
      }
      if (rule.file && !rule.composite) {
        const re = new RegExp('^' + rule.file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\{1\\}', '([^/]+)') + '$');
        if (re.test(file)) return { c, modes: col.modes, rule };
      }
    }
  }
  return null;
}

const isCodeOwned = (sync, file) => (sync.codeOwned || []).includes(file);

// ---------- types ----------

const DIMENSION = new Set(['spacing', 'radius', 'border-width', 'size', 'breakpoint', 'container', 'font-size', 'line-height', 'letter-spacing']);

// Returns a DTCG type, or null when the variable has no DTCG equivalent.
export function dtcgType(name, figmaType, scopes = [], sample) {
  const [first, second] = name.split('/');
  if (figmaType === 'COLOR') return 'color';
  if (figmaType === 'BOOLEAN') return null;
  if (figmaType === 'STRING') {
    if (typeof sample === 'string' && /^cubic-bezier\(/.test(sample)) return 'cubicBezier';
    if (first === 'easing' || (first === 'motion' && second === 'easing')) return 'cubicBezier';
    if (first === 'font-family' || scopes.includes('FONT_FAMILY') || /font-?family/i.test(name)) return 'fontFamily';
    return null;
  }
  if (first === 'columns' || (first === 'grid' && second === 'columns')) return 'number';
  if (first === 'font-weight' || scopes.includes('FONT_WEIGHT') || /font-?weight/i.test(name)) return 'fontWeight';
  if (first === 'duration' || (first === 'motion' && second === 'duration')) return 'duration';
  if (scopes.includes('OPACITY')) return 'number';
  if (DIMENSION.has(first) || first === 'grid') return 'dimension';
  return 'dimension';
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
  return typeof v.raw === 'number' ? round(v.raw) : v.raw; // fontWeight, number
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

// Canonical form for comparing DTCG values: sorted keys, numbers rounded.
export function canonical(v) {
  if (typeof v === 'number') return round(v, 4);
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical(v[k])]));
  return v;
}
export const sameValue = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

// ---------- scopes for new Figma variables ----------

const BG = ['FRAME_FILL', 'SHAPE_FILL'], TX = ['TEXT_FILL', 'SHAPE_FILL'], BD = ['STROKE_COLOR'];
export function scopesFor(c, n, ft) {
  const p = n.split('/'), first = p[0], last = p[p.length - 1];
  if (first === 'typography') return [{ 'font-family': 'FONT_FAMILY', 'font-weight': 'FONT_WEIGHT', 'font-size': 'FONT_SIZE', 'line-height': 'LINE_HEIGHT', 'letter-spacing': 'LETTER_SPACING' }[last] || 'ALL_SCOPES'];
  if (c === 'Primitives') return first === 'spacing' ? ['GAP', 'WIDTH_HEIGHT'] : [];
  if (ft === 'COLOR') {
    if (p.includes('text') || ['text', 'placeholder', 'label', 'description', 'title', 'message'].includes(last)) return TX;
    if (p.includes('border') || last === 'border') return BD;
    if (['canvas', 'surface', 'overlay', 'background'].some(k => p.includes(k))) return BG;
    return [];
  }
  if (first === 'radius' || last === 'radius') return ['CORNER_RADIUS'];
  if (first === 'border-width' || last === 'border-width') return ['STROKE_FLOAT'];
  if (first === 'size' || last === 'height' || last === 'max-width') return ['WIDTH_HEIGHT'];
  if (/padding|gap|offset|gutter|margin/.test(last)) return ['GAP'];
  return [];
}
export const codeSyntax = n => `var(--${n.split('/').join('-')})`;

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

export function figmaFromTokens(flat, sync) {
  const vars = {};
  const get = (c, n, t, d) => (vars[`${c}|${n}`] ??= { c, n, t, d: d || '', v: {} });
  for (const [file, tokens] of Object.entries(flat)) {
    if (isCodeOwned(sync, file)) continue;
    const route = routeFile(sync, file);
    if (!route) continue;
    if (route.composite === 'typography') {
      for (const [path, tok] of Object.entries(tokens)) {
        if (tok.type !== 'typography') continue;
        const role = toName(path.replace(/^typography\./, ''));
        for (const [prop, key] of Object.entries(TYPO_PROPS)) {
          const val = tok.value[key];
          const v = get(route.c, `typography/${role}/${prop}`, prop === 'font-family' ? 'STRING' : 'FLOAT', '');
          for (const m of route.modes) v.v[m] = isRef(val) ? { alias: toName(refPath(val)) } : { raw: val };
        }
      }
      continue;
    }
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
export function tokensFromFigma(actual, flat, sync, options = {}) {
  const next = JSON.parse(JSON.stringify(flat));
  const changes = [], warnings = [];
  const requireDescription = options.requireDescription ?? (file => file.startsWith('semantic/') || file.startsWith('component/'));
  const composites = {};
  for (const v of actual) {
    for (const route of routeVar(sync, v.c, v.n)) {
      if (route.composite === 'typography') {
        const parts = v.n.split('/');
        const prop = parts.pop();
        if (!TYPO_PROPS[prop]) { warnings.push(`${v.c}/${v.n} is not a typography property; not synced`); continue; }
        const role = parts.slice(1).join('.');
        const firstMode = sync.collections[v.c].modes[0];
        ((composites[route.file] ??= {})[role] ??= {})[TYPO_PROPS[prop]] = v.v[firstMode];
        continue;
      }
      const { file, mode } = route;
      if (isCodeOwned(sync, file)) continue;
      const sample = v.v[mode] && v.v[mode].raw;
      const type = dtcgType(v.n, v.t, v.s || [], sample);
      if (!type) { warnings.push(`${v.c}/${v.n} (${v.t}) has no DTCG type; not synced`); continue; }
      const rule = ruleFor(sync, v.c, v.n);
      const modes = sync.collections[v.c].modes;
      if (rule.file && modes.length > 1) {
        const keys = new Set(modes.map(m => valueKey(v.v[m])));
        if (keys.size > 1) warnings.push(`${v.c}/${v.n} differs between modes but ${file} holds one value. Add a perMode rule in ds.config.json.`);
      }
      const path = toPath(v.n);
      const tokens = (next[file] ??= {});
      const existing = tokens[path];
      const value = toDtcgValue(v.v[mode], type, existing?.value);
      if (!existing) {
        if (requireDescription(file) && !v.d) warnings.push(`${v.c}/${v.n} is new and has no description in Figma. Add one: checks require it.`);
        tokens[path] = { type, value, description: v.d || undefined };
        changes.push({ kind: 'new', file, path });
      } else if (!sameValue(existing.value, value)) {
        changes.push({ kind: 'value', file, path, from: existing.value, to: value });
        existing.value = value;
      }
    }
  }
  for (const [file, roles] of Object.entries(composites)) {
    const target = (next[file] ??= {});
    for (const role of Object.keys(roles).sort()) {
      const path = `typography.${role}`;
      const value = {};
      for (const key of Object.values(TYPO_PROPS)) {
        const fv = roles[role][key];
        if (!fv) { warnings.push(`typography/${role} is missing ${key} in Figma`); continue; }
        value[key] = fv.alias ? `{${toPath(fv.alias)}}` : fv.raw;
      }
      const existing = target[path];
      if (!existing) {
        if (requireDescription(file)) warnings.push(`typography/${role} is new. Add a description in tokens/${file}.tokens.json.`);
        target[path] = { type: 'typography', value };
        changes.push({ kind: 'new', file, path });
      } else if (!sameValue(existing.value, value)) {
        changes.push({ kind: 'value', file, path, from: existing.value, to: value });
        existing.value = value;
      }
    }
  }
  // Tokens in the repo that Figma does not have are kept, and reported.
  const inFigma = new Set();
  for (const v of actual) for (const r of routeVar(sync, v.c, v.n)) if (r.file && !r.composite) inFigma.add(`${r.file}|${toPath(v.n)}`);
  for (const [file, tokens] of Object.entries(flat)) {
    const route = routeFile(sync, file);
    if (!route || route.composite || isCodeOwned(sync, file)) continue;
    for (const [path, tok] of Object.entries(tokens)) {
      if (tok.type === 'transition') continue;
      if (!inFigma.has(`${file}|${path}`)) warnings.push(`${file}: ${path} is in the repo but not in Figma. Kept; delete or rename it in the repo if intended.`);
    }
  }
  const files = {};
  for (const [file, tokens] of Object.entries(next)) if (Object.keys(tokens).length) files[file] = serializeFile(tokens);
  return { files, changes, warnings };
}

// ---------- bootstrap: a structure for a repo without tokens ----------

// collections: [{ name, modes: [..] }] from Figma; actual: Figma variables.
// One file per first name segment for single-mode collections, one file per mode
// for multi-mode collections, and typography composites when found.
export function inferSync(collections, actual) {
  const sync = { collections: {}, codeOwned: [] };
  for (const col of collections) {
    const s = slug(col.name);
    const names = actual.filter(v => v.c === col.name).map(v => v.n);
    const rules = [];
    const typo = names.filter(n => n.startsWith('typography/'));
    if (typo.length && typo.every(n => TYPO_PROPS[n.split('/').pop()] && n.split('/').length >= 3)) {
      rules.push({ match: 'typography', composite: 'typography', file: `${s}/typography` });
    }
    if (col.modes.length === 1) rules.push({ match: '*', file: `${s}/{1}` });
    else rules.push({ match: '*', perMode: Object.fromEntries(col.modes.map(m => [m, `${s}/${slug(m)}`])) });
    sync.collections[col.name] = { modes: col.modes, rules };
  }
  return sync;
}

// A DTCG resolver for the files a sync config produces.
export function buildResolver(sync, files, name = 'Design tokens') {
  const sets = {}, modifiers = {}, order = [];
  const used = [...new Set(files)].sort();
  for (const [c, col] of Object.entries(sync.collections)) {
    const s = slug(c);
    const perMode = {};
    const always = [];
    for (const f of used) {
      const r = routeFile(sync, f);
      if (!r || r.c !== c) continue;
      if (r.rule.perMode) (perMode[r.modes[0]] ??= []).push(f);
      else always.push(f);
    }
    if (always.length) { sets[s] = { sources: always.map(f => ({ $ref: `${f}.tokens.json` })) }; order.push({ $ref: `#/sets/${s}` }); }
    const modesWithFiles = col.modes.filter(m => perMode[m]);
    if (modesWithFiles.length) {
      modifiers[s] = {
        default: modesWithFiles[0],
        contexts: Object.fromEntries(modesWithFiles.map(m => [m, perMode[m].map(f => ({ $ref: `${f}.tokens.json` }))])),
      };
      order.push({ $ref: `#/modifiers/${s}` });
    }
  }
  return { $schema: 'https://www.designtokens.org/schemas/2025.10/resolver.json', name, version: '2025.10', resolutionOrder: order, sets, modifiers };
}
