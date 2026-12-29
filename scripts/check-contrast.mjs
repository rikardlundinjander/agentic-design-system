// Checks WCAG contrast for every pair listed in ds.config.json, in every color mode.
// Add a pair whenever a new text, border or surface token is added.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, loadTokens, resolve, colorToRgba } from './lib/tokens.mjs';

const config = JSON.parse(readFileSync(join(ROOT, 'ds.config.json'), 'utf8'));
const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = ({ r, g, b }) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const failures = [];
let checked = 0;
for (const mode of config.modes.color) {
  const index = loadTokens({ color: mode, grid: 'desktop' });
  for (const pair of config.contrast) {
    for (const bg of pair.on) {
      const fg = colorToRgba(resolve(index, pair.token));
      const back = colorToRgba(resolve(index, bg));
      if (fg.a < 1 || back.a < 1) { failures.push(`${mode}: ${pair.token} on ${bg} uses transparency; contrast cannot be checked`); continue; }
      const r = ratio(fg, back);
      checked++;
      if (r < pair.min) failures.push(`${mode}: ${pair.token} on ${bg} is ${r.toFixed(2)}:1, needs ${pair.min}:1. Pick a darker or lighter primitive for one of them.`);
    }
  }
}

if (failures.length) {
  console.error(`Contrast check failed: ${failures.length} pair(s)\n`);
  for (const f of failures) console.error(`  ${f}`);
  process.exit(1);
}
console.log(`Contrast OK: ${checked} pairs across ${config.modes.color.length} color modes.`);
