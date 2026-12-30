// Builds the Figma plugin into figma-plugin/dist and a zip ready to import in Figma.
// Usage: node figma-plugin/build.mjs

import { build } from 'esbuild';
import { copyFileSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';

const DIR = dirname(new URL(import.meta.url).pathname);
const DIST = join(DIR, 'dist');
rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

await build({
  entryPoints: [join(DIR, 'src/code.js')],
  bundle: true,
  format: 'iife',
  target: 'es2017',
  outfile: join(DIST, 'code.js'),
  logLevel: 'warning',
});
copyFileSync(join(DIR, 'src/ui.html'), join(DIST, 'ui.html'));

// Zip with manifest and dist, for importing in Figma (Plugins > Development > Import plugin from manifest)
const pkg = join(DIR, '..', 'dist', 'figma-plugin');
rmSync(pkg, { recursive: true, force: true });
mkdirSync(join(pkg, 'dist'), { recursive: true });
copyFileSync(join(DIR, 'manifest.json'), join(pkg, 'manifest.json'));
copyFileSync(join(DIST, 'code.js'), join(pkg, 'dist', 'code.js'));
copyFileSync(join(DIST, 'ui.html'), join(pkg, 'dist', 'ui.html'));
writeFileSync(join(pkg, 'README.txt'), readFileSync(join(DIR, 'README.md'), 'utf8'));
execFileSync('zip', ['-qr', '../figma-plugin.zip', '.'], { cwd: pkg });
console.log(`Built figma-plugin/dist (code.js ${readFileSync(join(DIST, 'code.js')).length} bytes) and dist/figma-plugin.zip`);
