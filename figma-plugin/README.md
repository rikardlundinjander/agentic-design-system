# Figma sync plugin

Syncs Figma variables with the token files in this repo, in both directions. The translation is the same code the repo tests run (`scripts/lib/dtcg-figma.mjs`), so the plugin and the checks always agree.

## Install

1. Download `figma-plugin.zip` from the Storybook site (`/figma-plugin.zip`) or build it with `npm run plugin:build`, and unzip it.
2. In the Figma desktop app: Plugins > Development > Import plugin from manifest, and choose `manifest.json` in the unzipped folder.
3. Run it from Plugins > Development > Agentic Design System Sync.

## Use

**Compare** reads the token files from GitHub and shows both directions.

**Repo to Figma: Update Figma from repo.** Run in the main Figma file after a merge. Variables are updated by name and keep their ids, so text styles and bindings follow. Renames listed in `tokens/renames.json` are applied in place. Nothing is deleted; variables that exist only in Figma are listed.

**Figma to repo: Create pull request.** Run in a Figma branch where you changed variables. The plugin writes the changed token files to a new branch and opens a pull request. The repo's checks run on it like on any other change. Tokens missing in Figma are kept in the repo and listed as warnings, because a missing variable can be a mistake or a rename.

**Empty repo: Set up repository.** Point Settings at a repository without `tokens/system.resolver.json`, empty or not, and Compare offers to set it up. The plugin builds token files, a resolver and `ds.config.json` from the Figma file's variables and opens them as one pull request. A completely empty repository first gets a commit with a README, because a pull request needs a branch to point at.

The structure it chooses:

- A collection with one mode becomes one file per name group: `primitives/color`, `primitives/spacing`.
- A collection with several modes becomes one file per mode: `theme/light`, `theme/dark`.
- `typography/<role>/<property>` variables become one composite typography token per role.

Rename files or change the rules in `ds.config.json` before merging if you want another layout, then compare again.

## Structure: `figma.sync` in ds.config.json

The plugin knows nothing about collection names. `ds.config.json` says, per collection, which modes it has and which file each variable goes to. Rules are checked in order and the first match wins; `match` is the first part of the variable name, several separated by `|`, or `*` for anything.

```json
"sync": {
  "collections": {
    "Primitives": { "modes": ["Value"], "rules": [
      { "match": "color", "file": "primitive/color" },
      { "match": "spacing|radius", "file": "primitive/dimension" }
    ] },
    "Theme": { "modes": ["Light", "Dark"], "rules": [
      { "match": "*", "perMode": { "Light": "semantic/color.light", "Dark": "semantic/color.dark" } }
    ] },
    "Component": { "modes": ["Default"], "rules": [
      { "match": "*", "file": "component/{1}" }
    ] }
  },
  "codeOwned": ["semantic/motion"]
}
```

- `file`: one file. `{1}` is the first part of the name, so `button/radius` goes to `component/button`. In a collection with several modes the value must be the same in every mode; if not, the plugin warns.
- `perMode`: one file per mode.
- `composite: "typography"` with `file`: five variables per role become one typography token.
- `codeOwned`: files Figma never writes.

Variables in collections the config does not list are not synced. A repository with tokens but no `figma.sync` section gets an error that says so, instead of a guess.

## GitHub token

Reading a public repo needs no token. Creating pull requests needs a fine-grained personal access token:

- Repository access: only this repository
- Permissions: Contents (read and write), Pull requests (read and write)

The token is saved in your Figma account's plugin storage on your computer, not in the file.

## What is not synced

- Transitions (`semantic/motion`): Figma cannot store them; they live only in code.
- Typography is five variables per role in Figma and one composite token per role in code. The plugin converts between them.
