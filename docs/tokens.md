# Tokens

What each token role means and when to use it. Values live in `tokens/`; this file does not repeat them, so it cannot drift from them. Every semantic and component token also has a `$description` in its JSON file.

## Layers

```
component  ->  semantic  ->  primitive
```

| Layer | Folder | Holds | Use in components |
|---|---|---|---|
| Primitive | `tokens/primitive/` | Raw values named after the value: `color.neutral.600`, `spacing.400` (16px) | Spacing, padding and radius only, until a role exists |
| Semantic | `tokens/semantic/` | Roles: `color.text.primary`, `typography.body.md`, `size.control.md` | Yes |
| Component | `tokens/component/` | One component's values: `button.primary.default.background` | Yes, first choice |

Numeric steps follow `1px = 25`: `spacing.400` is 16px, `font-size.350` is 14px. Breakpoints and containers use names: `breakpoint.tablet`, `container.xl`.

## Modes

Defined in `tokens/system.resolver.json`.

| Modifier | Contexts | Files | In CSS |
|---|---|---|---|
| color | light (default), dark | `semantic/color.light`, `semantic/color.dark` | `[data-theme="dark"]`, or the system setting when no theme is set |
| viewport | desktop (default), tablet, mobile | `semantic/grid.desktop`, `.tablet`, `.mobile` | Media queries below 1024px and 640px |

## Color roles

### Backgrounds

| Token | Use for |
|---|---|
| `color.canvas.default` | The page background. |
| `color.surface.default` | Anything on the canvas: cards, panels, fields. |
| `color.surface.subtle` | Muted areas inside a surface. Do not put `text.tertiary` on it. |
| `color.surface.hover`, `.pressed` | Neutral elements being hovered or pressed. |
| `color.surface.inverse` | Inverted surfaces such as tooltips. Pair with `text.inverse`. |
| `color.surface.accent`, `.accent-hover`, `.accent-pressed` | The primary action. Pair with `text.on-accent`. |
| `color.surface.accent-subtle` | Selected rows, active tabs. |
| `color.surface.disabled` | Disabled controls. |
| `color.surface.transparent` | No fill, e.g. a ghost button at rest. |
| `color.overlay` | The scrim behind dialogs and sheets. |

### Text and icons

Icons use text tokens.

| Token | Use for |
|---|---|
| `color.text.primary` | Headings and body text. |
| `color.text.secondary` | Supporting text and descriptions. |
| `color.text.tertiary` | Metadata, placeholders, timestamps. Meets AA. Never for disabled. |
| `color.text.disabled` | Disabled controls only. Exempt from contrast rules. |
| `color.text.inverse` | Text on `surface.inverse`. |
| `color.text.accent` | Links and accent text. |
| `color.text.on-accent` | Text on `surface.accent`. |

### Borders

| Token | Use for |
|---|---|
| `color.border.subtle` | Dividers inside a surface. |
| `color.border.default` | Cards and panels. |
| `color.border.strong` | Emphasized borders, e.g. secondary buttons. |
| `color.border.input` | Form fields. Meets 3:1. |
| `color.border.focus` | Focus rings. Meets 3:1. |
| `color.border.disabled` | Disabled controls. |

### Status

Four statuses with the same five roles. Replace `{s}` with `danger`, `warning`, `success` or `info`.

| Token | Use for |
|---|---|
| `color.text.{s}` | Status text, e.g. an error under a field. |
| `color.surface.{s}-subtle` | Background of a notice or banner. |
| `color.surface.{s}` | Filled badges and indicators. |
| `color.text.on-{s}` | Text on `surface.{s}`. Dark on warning, white on the others. |
| `color.border.{s}` | Borders that signal status, e.g. a field with an error. |

Color is never the only signal: a status always has text.

## Typography

Eleven roles. In CSS each role is five variables: `--typography-{role}-font-family`, `-font-size`, `-font-weight`, `-line-height`, `-letter-spacing`. Never use the `font` shorthand.

| Role | Use for |
|---|---|
| `display` | Hero statements. At most one per page. |
| `heading.xl` | Page title. |
| `heading.lg` | Major section heading. |
| `heading.md` | Section heading. |
| `heading.sm` | Subsection heading, card title. |
| `body.lg` | Lead paragraph. |
| `body.md` | Default running text. |
| `body.sm` | Secondary text, dense lists, table cells, help and error text. |
| `label.md` | Text in controls: buttons, tabs, field labels. |
| `label.sm` | Small control text: tags, small buttons. |
| `caption` | Smallest informational text. |

The typeface is `font-family.sans`. It is a placeholder (Inter); the name stays when the typeface changes.

## Size and layout

| Token | Use for |
|---|---|
| `size.control.sm`, `.md`, `.lg` | Heights of buttons and inputs: 32, 40, 48px. Same size, same height. |
| `size.icon.sm`, `.md`, `.lg` | Icons: 16, 20, 24px. |
| `size.touch-target` | Minimum tap area on touch screens: 44px. |
| `radius.control` | Buttons, fields, tags. |
| `radius.container` | Cards, panels, dialogs. |
| `radius.pill` | Fully rounded elements. |
| `border-width.default`, `.focus` | Borders and focus rings. |
| `grid.columns`, `.gutter`, `.margin`, `.max-width` | Page templates only. Components never count columns. |

Spacing has no semantic tokens: use `spacing.*` steps directly, or a component token when the value has a role.

## Motion

| Token | Use for |
|---|---|
| `motion.transition.state` | Color changes such as hover and focus. |
| `motion.transition.enter`, `.exit` | Elements appearing and disappearing. |
| `motion.duration.*`, `motion.easing.*` | Building other transitions. |

With `prefers-reduced-motion: reduce`, components turn transitions off.

## Not in the system yet

Shadows and elevation, z-index levels, monospace, chart colors, selection color. They are added with the first component that needs them. See `docs/decisions.md`.
