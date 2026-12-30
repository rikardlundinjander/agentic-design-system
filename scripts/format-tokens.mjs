// Formats every token file the way the Figma sync writes it: same key order,
// $type hoisted to groups, two-space indent. Keeps diffs to real changes.
// Usage: node scripts/format-tokens.mjs          rewrite files
//        node scripts/format-tokens.mjs --check  fail if any file is not formatted

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ROOT } from './lib/tokens.mjs';
import { flattenFiles, serializeFile } from './lib/dtcg-figma.mjs';

const TOKENS = join(ROOT, 'tokens');
const check = process.argv.includes('--check');
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.tokens.json') ? [join(dir, e.name)] : []);

const unformatted = [];
for (const abs of walk(TOKENS)) {
  const key = relative(TOKENS, abs).replace('.tokens.json', '');
  const current = readFileSync(abs, 'utf8');
  const formatted = serializeFile(flattenFiles({ [key]: JSON.parse(current) })[key]);
  if (current !== formatted) {
    unformatted.push(relative(ROOT, abs));
    if (!check) writeFileSync(abs, formatted);
  }
}
if (check && unformatted.length) {
  console.error(`Token files not formatted: ${unformatted.join(', ')}\nRun npm run tokens:format.`);
  process.exit(1);
}
console.log(check ? 'Token files formatted.' : `Formatted ${unformatted.length} file(s)${unformatted.length ? ': ' + unformatted.join(', ') : ''}.`);
