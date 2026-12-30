// Figma-side sync logic, separate from the UI wiring so it can be run headless.
import {
  COLLECTIONS, flattenFiles, figmaFromTokens, diffFigma, tokensFromFigma, scopesFor, codeSyntax,
} from '../../scripts/lib/dtcg-figma.mjs';

let lastRepo = null; // { raw, text, renames } from the last compare
export const getLastRepo = () => lastRepo;

export async function readVariables() {
  const cols = await figma.variables.getLocalVariableCollectionsAsync();
  const all = await figma.variables.getLocalVariablesAsync();
  const nameById = Object.fromEntries(all.map(v => [v.id, v.name]));
  const modeName = {}, colName = {};
  for (const c of cols) { colName[c.id] = c.name; for (const m of c.modes) modeName[m.modeId] = m.name; }
  return all.map(v => {
    const out = {};
    for (const [mid, val] of Object.entries(v.valuesByMode)) {
      out[modeName[mid]] = val && typeof val === 'object' && val.type === 'VARIABLE_ALIAS' ? { alias: nameById[val.id] }
        : val && typeof val === 'object' && 'r' in val ? { color: [val.r, val.g, val.b, val.a] } : { raw: val };
    }
    return { c: colName[v.variableCollectionId], n: v.name, t: v.resolvedType, d: v.description || '', v: out };
  });
}

export async function compare(repo) {
  lastRepo = repo;
  const flat = flattenFiles(repo.raw);
  const actual = await readVariables();
  const pull = diffFigma(figmaFromTokens(flat), actual, repo.renames || []);
  const push = tokensFromFigma(actual, flat);
  const changedFiles = {};
  for (const [file, content] of Object.entries(push.files)) {
    if (content !== repo.text[file]) changedFiles[`tokens/${file}.tokens.json`] = content;
  }
  return {
    pull: {
      create: pull.create.map(v => `${v.c}/${v.n}`),
      update: pull.update.map(u => ({ name: `${u.c}/${u.n}`, what: [...new Set(u.changes.map(c => c.what))] })),
      rename: pull.rename.map(r => `${r.c}/${r.from} -> ${r.to}`),
      onlyInFigma: pull.onlyInFigma,
      unchanged: pull.unchanged,
    },
    push: { changes: push.changes.map(c => ({ kind: c.kind, file: c.file, path: c.path })), warnings: push.warnings, changedFiles },
  };
}

function toFigmaValue(v, byName) {
  if (v.alias) {
    const target = byName[v.alias];
    if (!target) throw new Error(`alias target ${v.alias} not found`);
    return figma.variables.createVariableAlias(target);
  }
  if (v.color) { const [r, g, b, a] = v.color; return { r, g, b, a: a ?? 1 }; }
  return v.raw;
}

export async function applyPull() {
  if (!lastRepo) throw new Error('Compare first.');
  const flat = flattenFiles(lastRepo.raw);
  const desired = figmaFromTokens(flat);
  const actual = await readVariables();
  const plan = diffFigma(desired, actual, lastRepo.renames || []);
  const report = { created: 0, updated: 0, renamed: 0, errors: [] };

  // Collections and modes
  const cols = await figma.variables.getLocalVariableCollectionsAsync();
  const colByName = Object.fromEntries(cols.map(c => [c.name, c]));
  const modeId = {};
  for (const [name, modes] of Object.entries(COLLECTIONS)) {
    let col = colByName[name];
    if (!col) { col = figma.variables.createVariableCollection(name); col.renameMode(col.modes[0].modeId, modes[0]); colByName[name] = col; }
    for (const m of modes) if (!col.modes.some(x => x.name === m)) col.addMode(m);
    modeId[name] = Object.fromEntries(col.modes.map(m => [m.name, m.modeId]));
  }

  let all = await figma.variables.getLocalVariablesAsync();
  const key = (c, n) => `${c}|${n}`;
  const colIdToName = Object.fromEntries(Object.values(colByName).map(c => [c.id, c.name]));
  const byKey = Object.fromEntries(all.map(v => [key(colIdToName[v.variableCollectionId], v.name), v]));

  // Renames keep the variable id, so bindings follow
  for (const r of plan.rename) {
    const v = byKey[key(r.c, r.from)];
    if (v) {
      v.name = r.to;
      v.setVariableCodeSyntax('WEB', codeSyntax(r.to)); // the CSS name follows the new name
      byKey[key(r.c, r.to)] = v; delete byKey[key(r.c, r.from)]; report.renamed++;
    }
  }
  // Create missing variables first, so aliases can point to them
  for (const want of plan.create) {
    const v = figma.variables.createVariable(want.n, colByName[want.c], want.t);
    v.scopes = scopesFor(want.c, want.n);
    v.setVariableCodeSyntax('WEB', codeSyntax(want.n));
    if (want.d) v.description = want.d;
    byKey[key(want.c, want.n)] = v;
    report.created++;
  }
  const byName = {};
  for (const v of Object.values(byKey)) byName[v.name] = v;

  // Fonts must be loaded before a font family variable changes
  const families = new Set();
  for (const w of [...plan.create, ...plan.update.map(u => u.want)]) {
    if (w.n.startsWith('font-family/')) for (const val of Object.values(w.v)) if (val.raw) families.add(val.raw);
  }
  for (const family of families) {
    for (const style of ['Regular', 'Medium']) {
      try { await figma.loadFontAsync({ family, style }); } catch (e) { report.errors.push(`Font ${family} ${style} is not available in Figma.`); }
    }
  }

  const writes = [...plan.create.map(w => ({ want: w, isNew: true })), ...plan.update.map(u => ({ want: u.want, isNew: false }))];
  for (const { want, isNew } of writes) {
    const v = byKey[key(want.c, want.n)];
    try {
      for (const [mode, val] of Object.entries(want.v)) v.setValueForMode(modeId[want.c][mode], toFigmaValue(val, byName));
      if (want.d && v.description !== want.d) v.description = want.d;
      if (!isNew) report.updated++;
    } catch (e) {
      report.errors.push(`${want.c}/${want.n}: ${e.message}`);
    }
  }
  return report;
}

