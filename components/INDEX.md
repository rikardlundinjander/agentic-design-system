# Component catalog

Read this before building anything. If a component here solves the task, use it or add a variant. Build a new component only when none fits, and add a line here in the same pull request.

| Component | Purpose | Use instead when |
|---|---|---|
| [Button](Button/Button.md) | Trigger an action: save, send, open a dialog. | Navigating to another page: use a link (or `Button asChild` around a link if it must look like an action). |
| [Input](Input/Input.md) | One line of text with a visible label, help text and error message. | Several lines of text: Textarea (not built yet). Choosing from options: Select (not built yet). |
| [Card](Card/Card.md) | Group related content on a surface: a plan, a setting, a small form. | A clickable row in a list: ListItem (not built yet). A page section without a border: plain layout. |

## Not built yet

These are referenced above. Do not build a substitute under another name; build the component named here, with a catalog file.

- Link
- Textarea
- Select
- ListItem
