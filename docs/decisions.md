# Decisions

Every decision that shapes the system, with the reason. Agents read this file before changing tokens or components. Add a line when a decision is made; change a line when a decision changes, and say what it replaced.

## Source of truth

| Decision | Reason |
|---|---|
| Tokens in `tokens/` (DTCG JSON) are the source of truth. | The agent works in the repo, so what it reads there must be true. Changes get review, history and checks. |
| Figma is an input, not a source. Changes in Figma are made in a branch and become a pull request against the JSON. | Designers keep a visual way in without creating a second truth. |
| Three inputs, one path: a Figma branch, a prompt to an agent, or a direct JSON edit. All go through a pull request and the same checks. | It does not matter where a change started. |
| The main Figma file is only changed by sync from code. If Figma and JSON differ, Figma is wrong. | Without this rule there are two truths as soon as something goes wrong. |

## Setup

| Decision | Reason |
|---|---|
| Platforms: web (CSS custom properties and Tailwind). | The first products are web. Style Dictionary can add platforms later. |
| Color modes: light and dark. Viewport modes: desktop, tablet, mobile. | Viewport modes hold the grid today and leave room for responsive type. |
| One brand. | No second brand exists yet. A brand layer between primitive and semantic is added when one does. |
| Figma plan is not Enterprise, so code-to-Figma sync is manual (a plugin button, or Claude via the Figma connection). | The Figma REST API for variables needs Enterprise. |
| A Figma plugin (`figma-plugin/`) syncs both ways: "Update Figma from repo" after a merge, "Create pull request" from a Figma branch. It replaces the one-off import script. | Without Enterprise, the Figma REST API cannot write variables, so a plugin is the way to sync. One plugin for both directions keeps a single translation. |
| The sync structure (collection and mode to file) lives in `ds.config.json` under `figma.sync`, not in code. | The plugin then works with other repos and other collection names. A repo without the section gets an error, not a guessed layout. |
| A repo without a resolver can be set up from Figma: the plugin derives a structure (one file per group for single-mode collections, one per mode otherwise), writes files, resolver and config, and opens one pull request. An empty repo gets a README commit first. | Starting a new system from an existing Figma file should not need hand-written JSON. The derived layout is a starting point, editable in the config before merging. |
| The translation between DTCG files and Figma variables lives in one module, `scripts/lib/dtcg-figma.mjs`, used by the plugin and by `npm run sync:test`. | The plugin and the checks can never disagree about the format. |
| Sync never deletes. Variables only in Figma, and tokens only in the repo, are listed and kept. Renames come from `tokens/renames.json`. | A missing token can be a mistake or a rename; only a person can tell. |
| Token files are formatted exactly as the sync writes them; `npm run check` fails on unformatted files (`npm run tokens:format` fixes them). | A pull request from Figma then only shows real changes. |
| UI base: shadcn as a starting point, rewritten to the system's tokens, with Radix underneath. Radix directly where shadcn's anatomy is wrong. Decided per component. | One vocabulary for the agent; no translation layer from shadcn names to system names. |
| Repo language: English. | Colleagues outside Sweden and all agent tools can read it. |

## Token format

| Decision | Reason |
|---|---|
| DTCG 2025.10, the first stable version. Files end in `.tokens.json`. | A stable standard that tools understand. |
| One layer and one mode per file. Mode files contain exactly the same token names. | Switching mode is switching file. The check fails if a name is missing in one mode. |
| `$type` on groups, not on every token. | Half the file size, and one class of mistakes removed. |
| Colors are `{ colorSpace, components, hex }`; dimensions and durations are `{ value, unit }`. | Required by 2025.10. Tools can compute with values without parsing text. |
| `$description` on every semantic and component token, saying when to use it. | A semantic token without a description is a token the agent guesses about. |
| Three layers. Primitives reference nothing; semantic references primitives; component references semantic. Padding, gap and radius in components may reference primitives until three components share the same value and intent. Color always goes through semantic. | Predictable aliasing; one place to change each decision. |
| Composite tokens for typography and transitions only. | These values are always applied together. Borders and shadows combine differently per component. |
| Typography composites and transitions are owned by code. Figma stores typography as five variables per role and cannot store transitions; the import script builds the composites. | Figma's format should not decide the code's format. |
| In CSS, each typography composite becomes one variable per property, e.g. `--typography-body-md-font-size`. No shorthand. | The CSS `font` shorthand drops letter spacing. One variable per property keeps every value addressable. |
| How token files combine is described in `tokens/system.resolver.json` (DTCG Resolver Module 2025.10): a foundation set, a component set, and two modifiers, color (light, dark) and viewport (desktop, tablet, mobile). The check fails if a token file is not listed in it. | Modes live in a standard file that the build tool and agents both read, not in build-script logic. |

## Build tool

Decision: **Terrazzo** builds `dist/css/tokens.css` from the resolver. Replaced Style Dictionary on 29 December 2026.

Both tools were run on the same tokens and the resolved values were compared: identical in every scope (light, dark by attribute, dark by system preference, tablet, mobile). The only differences were notation (`150ms` vs `0.15s`, quoted font names).

| Criterion | Style Dictionary 5.8 | Terrazzo 2.11 | Own script |
|---|---|---|---|
| Reads DTCG 2025.10 colors and dimensions | Yes | Yes | Would have to be written |
| Modes | Not a concept: five separate runs and a custom output format, with the logic in a build script | Reads the standard resolver file; each mode block contains only the tokens that change | Would have to implement resolver semantics |
| Typography composites | Shorthand broke line height; expanded variables lost their references | Expanded variables keep their references | Full control |
| Build code to maintain | About 90 lines | About 30 lines of config | About 150 lines for CSS only, more per platform |
| Platforms | Widest: web, iOS, Android and more | CSS, Sass, JS/TS, Swift, Tailwind | Only what we write |
| Community and documentation | Largest | Smaller | None outside this repo |

Reasons: modes in a standard file that agents can read; less code to maintain; references kept all the way to CSS. An own script was rejected because the translation to each platform is the same problem for everyone and adds nothing distinctive. Revisit if an Android output is needed and Terrazzo does not provide one: Style Dictionary can read the same token files.
| Line height is a px dimension inside the typography composite. | Matches the 4px grid. To verify: DTCG 2025.10 may expect a unitless number for `lineHeight`; adjust in the build if a tool rejects it. |

## Typography

| Decision | Reason |
|---|---|
| Typeface: Inter, Regular (400) and Medium (500), as a placeholder. The token is named `font-family.sans` so the typeface can change without renaming anything. Apps load Inter themselves. | The final typeface is not decided (Helvetica Neue and Helvetica Now Text have both been tried). Inter is free and has both weights. |
| Eleven roles: display, heading xl to sm, body lg to sm, label md and sm, caption. Label is for text in controls, body for running text. | Covers product UI without decorative roles. |
| Line heights sit on the 4px grid. Negative letter spacing from 20px and up. | Rhythm with the spacing scale; Helvetica needs tightening at larger sizes. |

## Color

| Decision | Reason |
|---|---|
| Neutral scale from `#F5F5F5` to `#111111`, even in perceived lightness (OKLCH), with tighter steps at the light end. | Surfaces and borders need small differences near white. |
| Canvas is the page background; surface is what sits on it. Light: light grey canvas, white surface. Dark: `#111111` canvas, `#2A2A2A` surface. | Two levels give hierarchy without shadows. |
| The accent hover gets darker in both modes. | White text on a lighter blue fails AA in dark mode. |
| Tertiary text is not disabled. Tertiary carries information and must meet AA; disabled is exempt. Tertiary does not meet AA on `surface.subtle`, so it is not used there. | Mixing them makes disabled controls look like metadata and pushes metadata below AA. |
| Four statuses (danger, warning, success, info) with the same five roles. Warning uses dark text on yellow. | White on yellow never reaches 4.5:1 while it still reads as yellow. |
| Color is never the only signal for status. | Accessibility. |

## Components

| Decision | Reason |
|---|---|
| React and TypeScript. Components are styled with CSS Modules that use component tokens directly, e.g. `var(--button-primary-default-background)`. | One vocabulary from token to code. No translation from shadcn or Tailwind names to system names. |
| Anatomy follows shadcn (e.g. Card, CardHeader, CardTitle), styling is the system's own. Radix is used where it adds behavior: `Slot` for `Button asChild`. | Proven structure without inheriting shadcn's look or variable names. |
| Tailwind is not used inside components. Apps may use it; a Tailwind theme output can be added to the build when an app needs it. | Components need no utility classes, and a second naming scheme would give agents two vocabularies. |
| Components use component tokens; a component token is added when a component needs a value, e.g. `card.footer-gap`. | The catalog and tokens show exactly what a component depends on. |
| Every component has stories for each variant and state, and a catalog file. `npm run check` type-checks and builds Storybook. | A component that does not build or has no catalog entry is not done. |
| Storybook has a theme switch in the toolbar that sets `data-theme` on the page. | Every component is reviewed in light and dark. |

## Size and layout

| Decision | Reason |
|---|---|
| Control heights are fixed: 32, 40, 48px. Buttons and inputs of the same size always have the same height. No vertical padding tokens. | Padding plus line height gave a 36px button next to a 40px input. |
| Grid: desktop 12 columns, 24px gutter, 48px margin; tablet 8, 24, 32; mobile 4, 16, 16. Max width 1280px. Breakpoints 640, 1024, 1440. | Gutter matches the body line height; margin is never smaller than the gutter. |
| Components never count grid columns. Columns belong to page templates; components use layout primitives (stack, wrapping row, sidebar plus content, auto-fit grid with a minimum column width). | Fewer numbers for the agent to get wrong; works on every screen. |

## Not yet in the system

| Missing | Added when |
|---|---|
| Shadows or elevation, and z-index levels | The first dialog, menu or tooltip. |
| Monospace, chart palette, selection color | A product needs them. |
