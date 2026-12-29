# Card

## Purpose

Groups related content on a surface: a plan, a setting, a summary, a small form.

## Use when

- Several items belong together and should read as one unit.
- Content sits on the canvas and needs its own surface.

## Do not use when

- The whole card should be clickable. Use ListItem for rows (not built yet), or put a Button or link inside the card. A clickable card hides its action from keyboard and screen reader users.
- You only need spacing between page sections. Use layout, not a card without a purpose.
- You want a card inside a card. Use a divider or a heading inside one card instead.

## Anatomy

| Part | Element | Purpose |
|---|---|---|
| `Card` | `div` | The surface. |
| `CardHeader` | `div` | Title and description. |
| `CardTitle` | `h3` by default, `as="h2"` or `h4` | Heading. Pick the level that fits the page outline; the look stays the same. |
| `CardDescription` | `p` | Supporting text under the title. |
| `CardContent` | `div` | Body. |
| `CardFooter` | `div` | Actions. At most one primary button. |

All parts except `Card` are optional.

## Tokens

`card.background`, `card.border`, `card.border-width`, `card.radius`, `card.padding`, `card.gap`, `card.header-gap`, `card.footer-gap`, `card.title`, `card.description`, `card.text`. Typography: `typography.heading.sm` for the title, `typography.body.sm` for the description, `typography.body.md` for content.

## Accessibility

- `CardTitle` is a real heading so the card appears in the page outline.
- No elevation or shadow: the card separates from the canvas with surface color and border, which also works in dark mode.

## Related

- **Button:** goes in `CardFooter`; the footer handles spacing.
- **Input:** goes in `CardContent`.
