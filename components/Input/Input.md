# Input

## Purpose

One line of text, with a visible label and optional help text or error message.

## Use when

- The user types a short value: name, email, search term, amount.

## Do not use when

- The value is several lines long. Use Textarea (not built yet).
- The user picks from a fixed set of options. Use Select or radio buttons (not built yet).
- You need an input without a label. Every input has a visible `label`; placeholder text is not a label. In very dense UI, still pass a label and ask before hiding it.

## Variants, sizes, states

| Axis | Values | When |
|---|---|---|
| Size | One size, 40px high | Matches the `md` button so they align side by side. |
| States | default, hover, focus, disabled | Focus thickens the border without changing the field's size. |
| Invalid | set by passing `error` | Combines with the other states: a field can be invalid and focused. |

## Tokens

`input.{state}.{background|border|text|placeholder}`, `input.invalid.border`, `input.invalid.message`, `input.label`, `input.description`, `input.height`, `input.padding-x`, `input.radius`, `input.border-width`, `input.focus.border-width`, `input.gap`, `input.transition`. Typography: `typography.label.md` for the label, `typography.body.md` for the value, `typography.body.sm` for help and error text.

## Accessibility

- `label` is required and connected to the field.
- `error` sets `aria-invalid`, links the message with `aria-describedby` and announces it. Write the error as what to do: "Enter a complete email address", not "Invalid input".
- Color is never the only signal: the error message is always shown as text.
- Placeholder text uses `text.tertiary`, which meets AA. It is an example, never an instruction the user needs after typing.

## Related

- **Button:** an `md` button next to an input has the same height.
- **Card:** small forms sit in `CardContent`; their actions go in `CardFooter`.
