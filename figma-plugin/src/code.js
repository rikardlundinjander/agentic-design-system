// Figma side of the token sync plugin: wires the UI (ui.html) to the sync logic.
// All translation between DTCG and Figma lives in scripts/lib/dtcg-figma.mjs,
// the same code the repo's tests run.

import { compare, applyPull, getLastRepo } from './sync.js';

figma.showUI(__html__, { width: 420, height: 640, themeColors: true });

figma.ui.onmessage = async msg => {
  try {
    if (msg.type === 'load-settings') {
      figma.ui.postMessage({ type: 'settings', settings: (await figma.clientStorage.getAsync('settings')) || null });
    } else if (msg.type === 'save-settings') {
      await figma.clientStorage.setAsync('settings', msg.settings);
    } else if (msg.type === 'compare') {
      figma.ui.postMessage({ type: 'compared', result: await compare(msg.repo) });
    } else if (msg.type === 'apply-pull') {
      const report = await applyPull();
      figma.ui.postMessage({ type: 'pulled', report, result: await compare(getLastRepo()) });
    } else if (msg.type === 'open') {
      figma.openExternal(msg.url);
    }
  } catch (e) {
    figma.ui.postMessage({ type: 'error', message: e.message || String(e) });
  }
};
