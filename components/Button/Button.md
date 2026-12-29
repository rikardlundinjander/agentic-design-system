# Button

## Purpose

Triggers an action on the current page: save, send, delete, open a dialog.

## Use when

- The user does something that changes data or opens something.
- A form is submitted (`type="submit"`).

## Do not use when

- The user goes to another page. Use a link. If it must look like an action, use `<Button asChild><a href="...">...</a></Button>`.
- The action is a toggle with an on and off state. A Switch or ToggleButton is needed (not built yet).
- You want a new look for one button. Change a component token for all buttons, or propose a new variant.

## Variants, sizes, states

| Axis | Values | When |
|---|---|---|
| `variant` | `primary` | The main action. At most one per view or card. |
| | `secondary` | Alternatives to the main action, e.g. Cancel. |
| | `ghost` | Low-emphasis actions in dense UI, toolbars, card footers. |
| `size` | `sm` (32px), `md` (40px, default), `lg` (48px) | Match the height of inputs next to it. |
| States | default, hover, pressed (`:active`), focus (`:focus-visible` ring), disabled | All variants have all states. |

## Tokens

`button.{variant}.{state}.{background|text|border}`, `button.{size}.height`, `button.{size}.padding-x`, `button.radius`, `button.border-width`, `button.gap`, `button.focus.border`, `button.focus.border-width`, `button.focus.offset`, `button.transition`. Typography: `typography.label.md` (`label.sm` for `sm`).

To change all buttons at once, change the alias of a component token, e.g. `button.radius` to `{radius.pill}` for rounded buttons. Never override a token for one button.

## Accessibility

- An icon-only button needs `aria-label`. The visible icon is not a name.
- Disabled buttons cannot be focused. If the user needs to learn why an action is unavailable, keep the button enabled and explain on click, or show the reason next to it.
- `type` defaults to `button` so a button inside a form does not submit it by accident. Set `type="submit"` explicitly.

## Related

- **Link:** navigation. Different element, different expectations (opens in a new tab with a modifier key, appears in history).
- **Card footer:** buttons in a card footer use `CardFooter` for spacing; do not add margins.
