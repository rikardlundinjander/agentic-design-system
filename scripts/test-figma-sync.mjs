// Tests the Figma sync core against the real token files, without Figma.
// Usage: node scripts/test-figma-sync.mjs [figma-export.json]
// With an export from the Figma file, also reports how Figma differs from the repo.

import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ROOT } from './lib/tokens.mjs';
import { flattenFiles, figmaFromTokens, diffFigma, tokensFromFigma, inferSync, buildResolver } from './lib/dtcg-figma.mjs';

const TOKENS = join(ROOT, 'tokens');
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.tokens.json') ? [join(dir, e.name)] : []);
const raw = {}, text = {};
for (const abs of walk(TOKENS)) {
  const key = relative(TOKENS, abs).replace('.tokens.json', '');
  text[key] = readFileSync(abs, 'utf8');
  raw[key] = JSON.parse(text[key]);
}
const sync = JSON.parse(readFileSync(join(ROOT, 'ds.config.json'), 'utf8')).figma.sync;
const flat = flattenFiles(raw);
const desired = figmaFromTokens(flat, sync);
const clone = x => JSON.parse(JSON.stringify(x));
const find = (vars, c, n) => vars.find(v => v.c === c && v.n === n);

let failed = 0;
const test = (name, fn) => {
  try { fn(); console.log(`  ok    ${name}`); } catch (e) { failed++; console.log(`  FAIL  ${name}\n        ${e.message}`); }
};
const eq = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };

console.log(`Figma sync core: ${desired.length} variables from ${Object.keys(raw).length} token files`);

test('pull with Figma already in sync changes nothing', () => {
  const d = diffFigma(desired, clone(desired));
  eq([d.create.length, d.update.length, d.rename.length, d.onlyInFigma.length], [0, 0, 0, 0], 'diff');
});

test('round trip repo -> Figma -> repo is byte-identical', () => {
  const { files, changes, warnings } = tokensFromFigma(clone(desired), flat, sync);
  eq(changes, [], 'changes');
  eq(warnings, [], 'warnings');
  const differing = Object.keys(text).filter(f => files[f] !== text[f]);
  eq(differing, [], 'files that differ');
});

test('alias change in Figma becomes one change in the right file', () => {
  const actual = clone(desired);
  find(actual, 'Component', 'button/radius').v.Default = { alias: 'radius/pill' };
  const { files, changes } = tokensFromFigma(actual, flat, sync);
  eq(changes.map(c => `${c.kind} ${c.file} ${c.path} ${c.to}`), ['value component/button button.radius {radius.pill}'], 'changes');
  eq(Object.keys(text).filter(f => files[f] !== text[f]), ['component/button'], 'changed files');
  const d = diffFigma(desired, actual);
  eq(d.update.map(u => u.n), ['button/radius'], 'pull diff');
});

test('color change in Figma keeps DTCG 2025.10 color format', () => {
  const actual = clone(desired);
  find(actual, 'Primitives', 'color/blue/600').v.Value = { color: [0, 0, 0, 1] };
  const { changes } = tokensFromFigma(actual, flat, sync);
  eq(changes[0].to, { colorSpace: 'srgb', components: [0, 0, 0], hex: '#000000' }, 'value');
});

test('typography change in Figma updates the composite', () => {
  const actual = clone(desired);
  find(actual, 'Device', 'typography/body/md/font-size').v = { Desktop: { alias: 'font-size/450' }, Tablet: { alias: 'font-size/450' }, Mobile: { alias: 'font-size/450' } };
  const { changes } = tokensFromFigma(actual, flat, sync);
  eq(changes.map(c => `${c.file} ${c.path} ${c.to.fontSize}`), ['semantic/typography typography.body.md {font-size.450}'], 'changes');
});

test('new variable in Figma is added with a warning when it has no description', () => {
  const actual = clone(desired);
  actual.push({ c: 'Component', n: 'button/shape/pill/radius', t: 'FLOAT', d: '', v: { Default: { alias: 'radius/pill' } } });
  const { changes, warnings } = tokensFromFigma(actual, flat, sync);
  eq(changes.map(c => `${c.kind} ${c.file} ${c.path}`), ['new component/button button.shape.pill.radius'], 'changes');
  if (!warnings.some(w => w.includes('no description'))) throw new Error('missing description warning');
});

test('variable missing in Figma is kept in the repo and reported', () => {
  const actual = clone(desired).filter(v => !(v.c === 'Component' && v.n === 'card/gap'));
  const { files, warnings } = tokensFromFigma(actual, flat, sync);
  eq(files['component/card'], text['component/card'], 'card file unchanged');
  if (!warnings.some(w => w.includes('card.gap'))) throw new Error('missing warning for card.gap');
});

test('rename in renames.json renames the Figma variable in place', () => {
  const actual = clone(desired);
  find(actual, 'Primitives', 'font-family/sans').n = 'font-family/old-name';
  const d = diffFigma(desired, actual, [{ from: 'font-family.old-name', to: 'font-family.sans' }]);
  eq(d.rename, [{ c: 'Primitives', from: 'font-family/old-name', to: 'font-family/sans' }], 'rename');
  eq(d.create.length, 0, 'creates');
});

test('dark mode and viewport modes stay separate', () => {
  const actual = clone(desired);
  find(actual, 'Theme', 'color/text/primary').v.Dark = { alias: 'color/neutral/100' };
  find(actual, 'Device', 'grid/margin').v.Mobile = { alias: 'spacing/600' };
  const { changes } = tokensFromFigma(actual, flat, sync);
  eq(changes.map(c => `${c.file} ${c.path}`).sort(), ['semantic/color.dark color.text.primary', 'semantic/grid.mobile grid.margin'], 'changes');
});

// ---------- a different structure, from config only ----------

const otherSync = {
  collections: {
    Colors: { modes: ['Value'], rules: [{ match: '*', file: 'base/colors' }] },
    Brand: { modes: ['Light', 'Dark'], rules: [{ match: '*', perMode: { Light: 'brand/light', Dark: 'brand/dark' } }] },
    Spacing: { modes: ['Value'], rules: [{ match: '*', file: 'base/{1}' }] },
  },
  codeOwned: [],
};
const otherFigma = [
  { c: 'Colors', n: 'grey/100', t: 'COLOR', d: '', v: { Value: { color: [0.96, 0.96, 0.96, 1] } } },
  { c: 'Colors', n: 'grey/900', t: 'COLOR', d: '', v: { Value: { color: [0.07, 0.07, 0.07, 1] } } },
  { c: 'Brand', n: 'bg/page', t: 'COLOR', d: 'Page background.', v: { Light: { alias: 'grey/100' }, Dark: { alias: 'grey/900' } } },
  { c: 'Spacing', n: 'space/small', t: 'FLOAT', d: '', v: { Value: { raw: 8 } } },
  { c: 'Spacing', n: 'gap/default', t: 'FLOAT', d: '', v: { Value: { alias: 'space/small' } } },
];

test('another structure: files come from the config, not from fixed names', () => {
  const { files, warnings } = tokensFromFigma(otherFigma, {}, otherSync);
  eq(Object.keys(files).sort(), ['base/colors', 'base/gap', 'base/space', 'brand/dark', 'brand/light'], 'files');
  eq(JSON.parse(files['brand/dark']).bg.page.$value, '{grey.900}', 'dark alias');
  eq(warnings, [], 'warnings');
});

test('another structure: round trip Figma -> repo -> Figma changes nothing', () => {
  const { files } = tokensFromFigma(otherFigma, {}, otherSync);
  const back = figmaFromTokens(flattenFiles(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, JSON.parse(v)]))), otherSync);
  const d = diffFigma(back, clone(otherFigma));
  eq([d.create.length, d.update.length, d.onlyInFigma.length], [0, 0, 0], 'diff');
});

test('one file for several modes warns when the modes differ', () => {
  const sync2 = { collections: { Brand: { modes: ['Light', 'Dark'], rules: [{ match: '*', file: 'brand/all' }] } } };
  const { warnings } = tokensFromFigma([otherFigma[2]], {}, sync2);
  if (!warnings.some(w => w.includes('perMode'))) throw new Error('missing mode warning');
});

// ---------- bootstrap: empty repo from this Figma file ----------

test('bootstrap from Figma builds a structure, files and a resolver that rebuild the same Figma', () => {
  const collections = Object.entries(sync.collections).map(([name, col]) => ({ name, modes: col.modes }));
  const inferred = inferSync(collections, desired);
  const { files } = tokensFromFigma(clone(desired), {}, inferred, { requireDescription: () => false });
  const parsed = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, JSON.parse(v)]));
  const back = figmaFromTokens(flattenFiles(parsed), inferred);
  const d = diffFigma(back, clone(desired));
  eq([d.create.length, d.update.length, d.onlyInFigma.length], [0, 0, 0], 'diff');
  const resolver = buildResolver(inferred, Object.keys(files));
  const refs = JSON.stringify(resolver).match(/[\w./-]+\.tokens\.json/g).map(r => r.replace('.tokens.json', '')).sort();
  eq(refs, Object.keys(files).sort(), 'resolver lists every file');
  eq(Object.keys(resolver.modifiers).sort(), ['device', 'theme'], 'modifiers');
});

const exportFile = process.argv[2];
if (exportFile) {
  const actual = JSON.parse(readFileSync(exportFile, 'utf8')).vars;
  const d = diffFigma(desired, actual);
  console.log(`\nFigma file vs repo: ${d.unchanged} in sync, ${d.update.length} to update, ${d.create.length} to create, ${d.onlyInFigma.length} only in Figma`);
  for (const u of d.update) console.log(`  update ${u.c}/${u.n}: ${u.changes.map(c => `${c.what}${c.mode ? ' ' + c.mode : ''}`).join(', ')}`);
  for (const c of d.create) console.log(`  create ${c.c}/${c.n}`);
  for (const o of d.onlyInFigma) console.log(`  only in Figma ${o}`);
}

if (failed) { console.error(`\n${failed} test(s) failed`); process.exit(1); }
console.log('All sync tests passed.');
