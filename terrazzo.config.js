// Builds dist/css/tokens.css from tokens/system.resolver.json.
// Modes come from the resolver: color (light, dark) and viewport (desktop, tablet, mobile).
// Generated files are never committed. Edit tokens/, then run npm run build.

import { defineConfig } from '@terrazzo/cli';
import css from '@terrazzo/plugin-css';

const root = c => `:root {\n${c}\n}`;
const media = (q, sel, c) => `@media ${q} {\n  ${sel} {\n${c}\n  }\n}`;

export default defineConfig({
  tokens: ['./tokens/system.resolver.json'],
  outDir: './dist/css/',
  plugins: [
    css({
      filename: 'tokens.css',
      legacyHex: true,
      omitTypographyShorthand: true,
      permutations: [
        { input: { color: 'light', viewport: 'desktop' }, prepare: root },
        { input: { color: 'dark' }, only: { modifiers: ['color'], sets: ['foundation'] }, include: ['color.canvas.**', 'color.surface.**', 'color.text.**', 'color.border.**', 'color.overlay'], prepare: c => `[data-theme="dark"] {\n${c}\n}` },
        { input: { color: 'dark' }, only: { modifiers: ['color'], sets: ['foundation'] }, include: ['color.canvas.**', 'color.surface.**', 'color.text.**', 'color.border.**', 'color.overlay'], prepare: c => media('(prefers-color-scheme: dark)', ':root:not([data-theme="light"])', c) },
        { input: { viewport: 'tablet' }, only: { modifiers: ['viewport'], sets: ['foundation'] }, include: ['grid.**'], prepare: c => media('(max-width: 1023px)', ':root', c) },
        { input: { viewport: 'mobile' }, only: { modifiers: ['viewport'], sets: ['foundation'] }, include: ['grid.**'], prepare: c => media('(max-width: 639px)', ':root', c) },
      ],
    }),
  ],
});
