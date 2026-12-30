# Agentic Design System

A design system built for agents: tokens as the source of truth, components that use only those tokens, a catalog an agent reads before building, and checks that stop what instructions miss.

**Live Storybook:** https://rikardlundinjander.github.io/agentic-design-system/

## How it works

- **Tokens** in `tokens/` are DTCG 2025.10 JSON. `tokens/system.resolver.json` says how files combine into light, dark and viewport modes.
- **Build:** Terrazzo turns tokens into `dist/css/tokens.css`.
- **Components** in `components/` are React with CSS Modules that use component tokens. Each has stories and a catalog file.
- **Checks:** `npm run check` validates tokens, contrast, hardcoded values, types and the Storybook build. It runs on every pull request, and main only accepts merges that pass.
- **Figma** ([Agentic Design System, Foundation](https://www.figma.com/design/NLHyLpHwzSvNo5GOh88Awi/Agentic-Design-System---Foundation)) mirrors main. The [sync plugin](figma-plugin/README.md) updates Figma from the repo after a merge, and turns changes in a Figma branch into a pull request. Download: [figma-plugin.zip](https://rikardlundinjander.github.io/agentic-design-system/figma-plugin.zip).

## Making a change

Every change, from a person or an agent, goes the same way:

1. A branch.
2. A change to `tokens/` or `components/`.
3. `npm run check`.
4. A pull request that says what changed and why.

Agents: start with [AGENTS.md](AGENTS.md).

## Run it

```
npm ci
npm run storybook
```

Storybook opens on http://localhost:6006.

## Documentation

- [AGENTS.md](AGENTS.md): how agents work in this repo
- [components/INDEX.md](components/INDEX.md): component catalog
- [docs/tokens.md](docs/tokens.md): what each token role means
- [docs/decisions.md](docs/decisions.md): decisions and their reasons
