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

## GitHub token

Reading a public repo needs no token. Creating pull requests needs a fine-grained personal access token:

- Repository access: only this repository
- Permissions: Contents (read and write), Pull requests (read and write)

The token is saved in your Figma account's plugin storage on your computer, not in the file.

## What is not synced

- Transitions (`semantic/motion`): Figma cannot store them; they live only in code.
- Typography is five variables per role in Figma and one composite token per role in code. The plugin converts between them.
