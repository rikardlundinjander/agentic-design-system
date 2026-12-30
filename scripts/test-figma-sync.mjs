// Tests the Figma sync core against the real token files, without Figma.
// Usage: node scripts/test-figma-sync.mjs [figma-export.json]
// With an export from the Figma file, also reports how Figma differs from the repo.

import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ROOT } from './lib/tokens.mjs';
import { flattenFiles, figmaFromTokens, diffFigma, tokensFromFigma } from './lib/dtcg-figma.mjs';

const TOKENS = join(ROOT, 'tokens');
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.tokens.json') ? [join(dir, e.name)] : []);
const raw = {}, text = {};
for (const abs of walk(TOKENS)) {
  const key = relative(TOKENS, abs).replace('.tokens.json', '');
  text[key] = readFileSync(abs, 'utf8');
  raw[key] = JSON.parse(text[key]);
}
const flat = flattenFiles(raw);
const desired = figmaFromTokens(flat);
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
  const { files, changes, warnings } = tokensFromFigma(clone(desired), flat);
  eq(changes, [], 'changes');
  eq(warnings, [], 'warnings');
  const differing = Object.keys(text).filter(f => files[f] !== text[f]);
  eq(differing, [], 'files that differ');
});

test('alias change in Figma becomes one change in the right file', () => {
  const actual = clone(desired);
  find(actual, 'Component', 'button/radius').v.Default = { alias: 'radius/pill' };
  const { files, changes } = tokensFromFigma(actual, flat);
  eq(changes.map(c => `${c.kind} ${c.file} ${c.path} ${c.to}`), ['value component/button button.radius {radius.pill}'], 'changes');
  eq(Object.keys(text).filter(f => files[f] !== text[f]), ['component/button'], 'changed files');
  const d = diffFigma(desired, actual);
  eq(d.update.map(u => u.n), ['button/radius'], 'pull diff');
});

test('color change in Figma keeps DTCG 2025.10 color format', () => {
  const actual = clone(desired);
  find(actual, 'Primitives', 'color/blue/600').v.Value = { color: [0, 0, 0, 1] };
  const { changes } = tokensFromFigma(actual, flat);
  eq(changes[0].to, { colorSpace: 'srgb', components: [0, 0, 0], hex: '#000000' }, 'value');
});

test('typography change in Figma updates the composite', () => {
  const actual = clone(desired);
  find(actual, 'Device', 'typography/body/md/font-size').v = { Desktop: { alias: 'font-size/450' }, Tablet: { alias: 'font-size/450' }, Mobile: { alias: 'font-size/450' } };
  const { changes } = tokensFromFigma(actual, flat);
  eq(changes.map(c => `${c.file} ${c.path} ${c.to.fontSize}`), ['semantic/typography typography.body.md {font-size.450}'], 'changes');
});

test('new variable in Figma is added with a warning when it has no description', () => {
  const actual = clone(desired);
  actual.push({ c: 'Component', n: 'button/shape/pill/radius', t: 'FLOAT', d: '', v: { Default: { alias: 'radius/pill' } } });
  const { changes, warnings } = tokensFromFigma(actual, flat);
  eq(changes.map(c => `${c.kind} ${c.file} ${c.path}`), ['new component/button button.shape.pill.radius'], 'changes');
  if (!warnings.some(w => w.includes('no description'))) throw new Error('missing description warning');
});

test('variable missing in Figma is kept in the repo and reported', () => {
  const actual = clone(desired).filter(v => !(v.c === 'Component' && v.n === 'card/gap'));
  const { files, warnings } = tokensFromFigma(actual, flat);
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
  const { changes } = tokensFromFigma(actual, flat);
  eq(changes.map(c => `${c.file} ${c.path}`).sort(), ['semantic/color.dark color.text.primary', 'semantic/grid.mobile grid.margin'], 'changes');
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
