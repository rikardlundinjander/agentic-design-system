# AGENTS.md

This repo is a design system built for agents. Tokens in `tokens/` (DTCG JSON) are the source of truth; components in `components/` use only those tokens; checks stop what instructions miss.

## Read first

Before changing anything, read in this order:

1. `components/INDEX.md`: every component, what it is for and what to use instead.
2. `docs/decisions.md`: every decision with its reason. Do not reverse one without saying so in the pull request.
3. `docs/tokens.md`: what each token role means.
4. `ds.config.json`: platforms, modes, Figma file, which Figma collection goes to which token file (`figma.sync`) and the contrast pairs.
5. The catalog file of any component you will touch, e.g. `components/Button/Button.md`.

## Order of work

1. **Search before building.** If a component in INDEX solves the task, use it or add a variant. Example: a "danger button" is a new `variant` on Button, not a `DangerButton` component.
2. **Change at the highest level that is enough.** To make every button rounded, change the alias `button.radius` to `{radius.pill}`. Do not set a radius on one button.
3. **One branch and one pull request per change.** Main is protected; direct pushes are rejected.
4. **Run `npm run check` before opening the pull request** and fix what it reports. The messages say what to use instead.

## Rules

- **Only tokens in components.** No hex, px, ms or cubic-bezier values in `components/`. Example: `padding: 12px` becomes `padding: var(--spacing-300)`, or a component token if the value has a role.
- **Components use component tokens.** Add one when a component needs a value, e.g. `card.footer-gap`, in `tokens/component/`. Component tokens point to semantic tokens; padding, gap and radius may point to primitives.
- **Choose tokens by role, not by look.** Body text is `color.text.primary` even if another grey looks right. Two tokens with the same value are not interchangeable: `color.surface.accent` and `color.border.focus` are both blue for different reasons.
- **Tertiary text is not disabled.** `color.text.tertiary` carries information and meets AA; `color.text.disabled` is for disabled controls only.
- **Every mode has the same tokens.** A token added to `color.light` is added to `color.dark` in the same change.
- **New token files go in `tokens/system.resolver.json`,** or they are never built. If Figma should sync them, they also need a rule in `ds.config.json` under `figma.sync`.
- **New text and surface pairs go in `ds.config.json` under `contrast`,** so the check covers them.
- **Every token in semantic and component files has a `$description`** saying when to use it, not what it looks like.
- **Components never count grid columns.** Use flex or grid with gaps and minimum widths; columns belong to page templates.
- **Typeface by role, not by name.** Use `--typography-{role}-*`, never a font name.

## Ask before building when

- The answer decides which layer changes. Example: "make the button rounded": all buttons (change `button.radius`) or some (add a shape option)?
- A new token is needed and no existing role fits.
- A token would be removed or renamed. Renames go in `tokens/renames.json` so Figma can follow.
- The task conflicts with `docs/decisions.md`.

Otherwise make the most reasonable choice and state it in the pull request.

## Done means

- `npm run check` passes: token validation, contrast, hardcoded-value lint, build, type check, Storybook build.
- A new component has stories for every variant and state, a catalog file with the same headings as the others, and a line in `components/INDEX.md`.
- The pull request says what changed, which tokens were added or changed, which components look different, and why this solution was chosen.

## Never

- Hardcode design values in components.
- Edit generated files in `dist/` or `storybook-static/`. Edit `tokens/` and rebuild.
- Edit the main Figma file directly. It is synced from main after a merge with the plugin in `figma-plugin/`.
- Delete a token. Flag it in the pull request with where it is still used.
- Build a substitute for a component listed as "not built yet" in INDEX under another name.
- Reverse a decision in `docs/decisions.md` without updating it.

## Commands

| Command | Does |
|---|---|
| `npm run check` | Everything below, in order. Run before every pull request. |
| `npm run tokens:format` | Formats token files the way the Figma sync writes them |
| `npm run tokens:validate` | DTCG structure, aliases, layers, modes, descriptions, resolver coverage |
| `npm run tokens:contrast` | WCAG AA for every pair in `ds.config.json`, in light and dark |
| `npm run sync:test` | Tests the translation between token files and Figma variables |
| `npm run lint:hardcoded` | Hardcoded values in `components/` |
| `npm run build` | Tokens to `dist/css/tokens.css` with Terrazzo |
| `npm run typecheck` | TypeScript |
| `npm run plugin:build` | Builds the Figma sync plugin to `dist/figma-plugin.zip` |
| `npm run storybook` | Build tokens and start Storybook on port 6006 |

## Starting a new project from this template

When this repo is used as a template for a new product, run setup before anything else:

1. Ask about platforms, brand colors, typeface, light and dark, and whether Figma is an input. One question at a time, with a recommended default.
2. Replace the values in `tokens/primitive/` and the semantic mappings that change. Keep the token names; they are the vocabulary agents and components rely on.
3. Update `ds.config.json` (name, Figma file key, contrast pairs) and `docs/decisions.md` (what changed and why).
4. Run `npm run check` and open a pull request.
