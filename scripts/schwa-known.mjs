// Makes functions/schwa/known.data.js: what Schwa knows about every element, game, app, file, menu, setting and
// shortcut, read from the app's own lists. Nothing here is written by hand, so a new element or menu row is known as
// soon as this runs again: `npm run schwa` (test/schwa-known.test.mjs fails until it has).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import ts from 'typescript';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url)), OUT = 'functions/schwa/known.data.js';
const files = new Map();
const parse = (p) => files.get(p) ?? files.set(p, ts.createSourceFile(p, readFileSync(path.join(root, p), 'utf8'), ts.ScriptTarget.Latest, true, p.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)).get(p);
const each = (n, f) => { f(n); ts.forEachChild(n, (c) => each(c, f)); };
const constOf = (p, name) => { let hit = null; each(parse(p), (n) => { if (!hit && ts.isVariableDeclaration(n) && n.name.getText() === name) hit = n.initializer; }); if (!hit) throw new Error(`${name} isn’t in ${p}`); return hit; };
/** A list or a small function as the app has it, run by itself. `needs`: names from other files it only passes on. */
const valueOf = (p, name, needs = {}) => {
  const js = ts.transpileModule(`const it = ${constOf(p, name).getText()}; return it;`, { compilerOptions: { target: ts.ScriptTarget.ES2022 }, reportDiagnostics: false }).outputText;
  return new Function(...Object.keys(needs), js)(...Object.values(needs));
};
const any = new Proxy({}, { get: () => '' });

// ------------------------------------------------------------------ menus, from the code that draws them
// What a row says only in passing: while it runs, or when a document has several tabs.
const PASSING = /^Stop |^Preparing|\((all tabs|this tab)\)$/;
// The rows a lesson in a class has on a computer, and those that depend on how it is now.
const PAIRS = new Set(['show', 'hide', 'lock', 'unlock', 'setDate', 'changeDate']), IN_CLASS = [...PAIRS, 'share', 'learnersLink', 'rename', 'type', 'copy', 'toOtherClass', 'recap', 'print', 'plan', 'slides', 'offline', 'remove'];
const DEFS = 'src/lib/editorCommands.ts';
// What the code asks before it shows a row, when the answer is yes for a teacher's own work on a computer. A row behind any
// other question, or with another name at other times, is there only sometimes: Schwa says where it is and doesn't offer to show it.
const USUAL = /^(c\.lesson\.print|c\.oneButton && c\.view\.editing|c\.(?!videoRoom)\w+( \|\| c\.[\w?.]+)*|eff === 'edit' && !past|viewing|teacher|phone|docked|!writing|pageEdit|setPlacing|canEdit( \|\| canComment)?|canComment( && !inRunning)?|profileTeacher|canMerge|languageRows\.length && !inRunning|gate\('\w+'\) !== 'hide'|pages\.length > 0 && asTeacher|onSharePeople|canAdd|onSaved)$/;
function menusOf(p, start) {
  const out = [], seen = new Map();
  const commands = constOf(DEFS, 'EDITOR_COMMANDS');
  const commandOf = (id) => commands.properties.find((x) => x.name?.getText().replace(/['"]/g, '') === id)?.initializer;
  const prop = (o, k) => o?.properties?.find((x) => x.name?.getText().replace(/['"]/g, '') === k)?.initializer;
  const said = (n) => !n ? [] : ts.isStringLiteralLike(n) ? [n.text] : ts.isConditionalExpression(n) ? [...said(n.whenTrue), ...said(n.whenFalse)] : ts.isParenthesizedExpression(n) ? said(n.expression) : ts.isCallExpression(n) && n.expression.getText() === 'tr' ? said(n.arguments[0]) : [];
  const words = (n) => (n && ts.isArrayLiteralExpression(n) ? n.elements.filter(ts.isStringLiteralLike).map((x) => x.text) : []);
  const local = (name) => { let hit = null; each(parse(p), (n) => { if (!hit && ts.isVariableDeclaration(n) && n.name.getText() === name) hit = n.initializer; }); return hit; };
  const none = (n) => ts.isArrayLiteralExpression(n) ? !n.elements.length : ts.isParenthesizedExpression(n) ? none(n.expression) : n.getText() === 'undefined' || n.getText() === 'null';
  const put = (at, name, keys, may) => {
    const id = [...at, name].join('/'), had = seen.get(id);
    if (!had) { const r = { at, name, keys, may }; seen.set(id, r); out.push(r); } else if (!may) had.may = false;
  };
  const row = (o, at, may, def) => {
    const label = prop(o, 'label') ?? prop(def, 'label'), items = prop(o, 'items'), keys = [...words(prop(o, 'keys')), ...words(prop(def, 'keys')), ...said(prop(o, 'note'))];
    const names = said(label), some = may || names.filter((t) => !PASSING.test(t)).length > 1;
    for (const text of names) { if (items) walk(items, [...at, text], some); else if (at.length) put(at, text, keys, some); }
  };
  const walk = (n, at, may = false, deep = 0) => {
    if (!n || deep > 12) return;
    const on = (x, some = may) => walk(x, at, some, deep + 1);
    if (ts.isArrayLiteralExpression(n)) n.elements.forEach((x) => on(x));
    else if (ts.isSpreadElement(n) || ts.isParenthesizedExpression(n) || ts.isAsExpression(n)) on(n.expression);
    else if (ts.isConditionalExpression(n)) { const some = may || ((none(n.whenTrue) || none(n.whenFalse)) && !USUAL.test(n.condition.getText())); on(n.whenTrue, some); on(n.whenFalse, some || n.condition.getText() === 'canEdit'); }
    else if (ts.isBinaryExpression(n)) { on(n.left); on(n.right, may || (n.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && !USUAL.test(n.left.getText()))); }
    else if (ts.isObjectLiteralExpression(n)) { const from = n.properties.find(ts.isSpreadAssignment)?.expression; row(n, at, may, from && ts.isCallExpression(from) && from.arguments[0] && ts.isStringLiteralLike(from.arguments[0]) ? commandOf(from.arguments[0].text) : undefined); }
    else if (ts.isIdentifier(n)) { if (n.text !== 'undefined') on(local(n.text)); }
    else if (ts.isArrowFunction(n)) { if (!ts.isBlock(n.body)) on(n.body); else each(n.body, (x) => { if (ts.isReturnStatement(x)) on(x.expression); }); }
    else if (ts.isCallExpression(n)) {
      const f = n.expression.getText(), a = n.arguments[0];
      if (a && ts.isStringLiteralLike(a) && commandOf(a.text)) { const more = n.arguments[2]; row(more && ts.isObjectLiteralExpression(more) ? more : ts.factory.createObjectLiteralExpression(), at, may, commandOf(a.text)); }
      else if (f === 'fromList' && a && ts.isStringLiteralLike(a)) each(parse(p), (x) => { if (ts.isCallExpression(x) && x.expression.getText() === 'T' && x.arguments[0]?.text === a.text) for (const text of said(x.arguments[1])) put(at, text, [], may); });
      else if (f === 'menuList') on(a);
      // A lesson's own rows have one list (src/lib/lessonMenu.ts). One of each pair is there at a time.
      else if (f.startsWith('lessonRows(')) {
        const names = valueOf('src/lib/lessonMenu.ts', 'ROWS'), words = valueOf(p, 'WORDS');
        for (const id of IN_CLASS) put(at, names[id][0], words[id] ?? [], may || PAIRS.has(id));
      }
      else if (ts.isParenthesizedExpression(n.expression)) on(n.expression.expression);
    }
  };
  walk(start(p), []);
  return out.filter((r) => !PASSING.test(r.name));
}
const inJsx = (p) => { let hit = null; each(parse(p), (n) => { if (!hit && ts.isJsxAttribute(n) && n.name.getText() === 'menus' && n.initializer && ts.isJsxExpression(n.initializer) && ts.isArrayLiteralExpression(n.initializer.expression)) hit = n.initializer.expression; }); return hit; };
const MENUS = { lesson: ['src/editor/LessonMenus.tsx'], doc: ['src/collab/CollabDoc.tsx', inJsx], pdf: ['src/pdf/PdfFile.tsx'], cards: ['src/flash/FlashSet.tsx'], recording: ['src/media/SoundEditor.tsx'], video: ['src/video/VideoEditor.tsx'] };

// ------------------------------------------------------------------ settings, from the rows on the page
const jsxText = (n) => { let t = ''; each(n, (x) => { if (ts.isJsxText(x)) t += x.text; else if (ts.isCallExpression(x) && x.expression.getText() === 'tr' && x.arguments[0] && ts.isStringLiteralLike(x.arguments[0])) t += x.arguments[0].text; }); return t.replace(/\s+/g, ' ').trim(); };
const attr = (el, k) => { const a = (el.openingElement ?? el).attributes.properties.find((x) => x.name?.getText() === k)?.initializer; return !a ? '' : ts.isStringLiteral(a) ? a.text : ts.isJsxExpression(a) && a.expression && ts.isStringLiteralLike(a.expression) ? a.expression.text : ''; };
const tag = (n) => (ts.isJsxElement(n) ? n.openingElement.tagName.getText() : ts.isJsxSelfClosingElement(n) ? n.tagName.getText() : '');
function settings() {
  const p = 'src/pages/SettingsPage.tsx', groupOf = valueOf(p, 'groupOf'), label = Object.fromEntries(valueOf(p, 'GROUPS').map((g) => [g.k, g.label])), out = [], slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const TEACHER = (t) => t !== 'Sign-in and email';
  const have = new Map(), put = (name, group, hint, words = '') => { const old = have.get(name); if (old) { old[2] ||= hint; old[3] = [old[3], words].filter(Boolean).join(' '); return; } const r = [name, label[group], hint, words]; have.set(name, r); out.push(r); };
  // The names Search everything knows, with their other words.
  const groups = new Map();
  each(parse(p), (n) => { if (tag(n) === 'Section' && TEACHER(attr(n, 'title'))) groups.set(slug(attr(n, 'title')), groupOf(attr(n, 'title'))); });
  for (const [title, to, about] of valueOf('src/search/sources.ts', 'SETTINGS', { canBuzz: () => true })) {
    const id = to.split('#set-')[1];
    if (id) put(title, id.startsWith('group-') ? id.slice(6) : groups.get(id) ?? groupOf(title), '', about);
  }
  each(parse(p), (n) => { if (tag(n) === 'Section' && TEACHER(attr(n, 'title')) && attr(n, 'title')) each(n, (x) => { if (tag(x) === 'Row' && attr(x, 'title')) put(attr(x, 'title'), groupOf(attr(n, 'title')), attr(x, 'hint')); }); });
  return out;
}
/** Messages and Discussion have rows of their own kind (ClassTalk.tsx): each with its line and what can be chosen there. */
function talkRows(list) {
  const p = 'src/components/ClassTalk.tsx', rows = [], names = Object.fromEntries(['WHO_NAMES', 'CALL_NAMES', 'KIND_NAMES', 'LESSON_NAMES', 'POST_NAMES'].map((k) => [k, Object.values(valueOf(p, k))]));
  const words = (n) => { let t = ''; if (n) each(n, (x) => { if (!t && ts.isStringLiteralLike(x)) t = x.text; }); return t; };
  let fields = null;
  each(parse(p), (n) => { if (ts.isFunctionDeclaration(n) && n.name?.text === list) fields = n; });
  if (!fields) throw new Error(`${list} isn’t in ${p}`);
  each(fields, (n) => {
    if (!['Row', 'OnOff', 'Chips'].includes(tag(n))) return;
    const get = (k) => (n.openingElement ?? n).attributes.properties.find((x) => x.name?.getText() === k)?.initializer, name = words(get('title')), src = n.getText(), known = Object.keys(names).find((k) => src.includes(k));
    // One that is there only when it has something to say.
    if (!name || /can’t post$/.test(name)) return;
    const about = words(get('about')), given = [...src.matchAll(/\{ v: '\w+', label: (?:tr\()?'([^']+)'/g)].map((m) => m[1]);
    rows.push([name, about, known ? names[known] : given]);
  });
  return rows;
}
function classSettings() {
  const p = 'src/components/ClassSettingsDialog.tsx', out = [];
  const names = Object.fromEntries(valueOf(p, 'sections').map((s) => [s.id, s.label]));
  each(parse(p), (n) => {
    // A part of the window: {...there('about')} gives it its id, and what it is to a screen reader on a computer or a phone.
    const id = tag(n) === 'section' && (n.openingElement ?? n).attributes.properties.map((x) => ts.isJsxSpreadAttribute(x) && x.expression.getText().match(/^there\('(\w+)'\)$/)?.[1]).find(Boolean);
    if (!id) return;
    const rows = new Set();
    each(n, (x) => {
      const cls = ts.isJsxElement(x) ? attr(x, 'className') : '';
      if (tag(x) === 'TermRow' && attr(x, 'label')) rows.add(attr(x, 'label'));
      if (/\bcs-row\b|\bswitch-row\b/.test(cls)) { let first = ''; each(x, (y) => { if (!first && ['b', 'strong', 'span'].includes(tag(y)) && !/hint/.test(attr(y, 'className'))) { const own = y.children.map((c) => (ts.isJsxText(c) || ts.isJsxExpression(c) ? jsxText(c) : '')).join(' ').trim(); if (own) first = own; } }); if (first) rows.add(first); }
    });
    const talk = id === 'messages' ? [["Learners’ ages", 'Only teachers see this. If the ages are mixed, choose the youngest.', Object.values(valueOf('src/components/ClassAges.tsx', 'AGE_NAMES'))], ...talkRows('MessageFields')] : id === 'discussion' ? talkRows('DiscussionFields') : [];
    out.push([names[id], [...rows, ...talk.map(([r]) => r)], jsxText(n).slice(0, 600), ...(talk.length ? [talk.map(([, about, given]) => [about, given])] : [])]);
  });
  if (out.length !== Object.keys(names).length) throw new Error(`Some parts of the class settings aren’t found in ${p}`);
  return out;
}

// ------------------------------------------------------------------ all of it
export async function known() {
  const vite = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  const c = await vite.ssrLoadModule('/src/editor/addCatalogue.ts'), { searchAdds } = await vite.ssrLoadModule('/src/editor/addSearch.ts'), mini = await vite.ssrLoadModule('/src/minigames/model.ts'), keys = await vite.ssrLoadModule('/src/lib/shortcutTable.ts'), { IMPORT_TYPES } = await import('../functions/ai/import-types.js');
  // What only a document has (docCommands in src/collab/docKit.tsx); everything else can go in a lesson.
  const DOC = /^(h[1-3]|text|checklist|divider|cite|reflist)$|^(studio-|block-)/;
  const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);
  /** What to type in the Add window so that this is the first one there. */
  const typed = (key, tries, lesson) => tries.find((t) => { const h = searchAdds(t, { has: (k) => DOC.test(k) !== lesson || !lesson }).hits[0]; return h?.type === 'card' && h.key === key; });
  const add = [];
  for (const card of c.ADD_CARDS) {
    const real = c.realKinds(card), all = [...real, ...c.startKinds(card)];
    all.forEach((k, i) => {
      const doc = DOC.test(k.key), usual = i === 0, name = usual ? card.name : k.name.toLowerCase().startsWith(card.name.toLowerCase()) ? k.name : `${card.name} · ${low(k.name)}`;
      const type = typed(k.key, [usual ? card.name : k.name, `${card.name} ${k.name}`, ...(k.words ?? []), ...(usual ? card.words : [])], !doc);
      add.push([usual ? card.id : `${card.id}/${k.key}`, name, usual ? card.line : k.line, [...new Set([...(usual ? [...card.words, ...card.old] : []), ...(k.words ?? []), ...(usual ? [k.name] : [])])].join(', '), c.groupOf(card.group).name, type ?? (usual ? card.name : k.name), doc ? 'doc' : card.group === 'teacher' ? 'training' : 'lesson', usual ? card.name : `${card.name} · ${low(k.name)}`, usual ? card.onPaper : k.onPaper ?? '', ((usual ? card : k).ways ?? []).join()]);
    });
  }
  const apps = valueOf('src/components/AppGrid.tsx', 'APPS', { APP_COLOURS: any, TOOL_COLOURS: any, HOME_COLOR: '' }).filter((a) => !a.only && a.to).map((a) => [a.k, a.name, a.about, valueOf('src/search/sources.ts', 'OLD_NAMES')[a.k] ?? '', a.to]);
  const kinds = valueOf('src/lib/sharedDocs.ts', 'KIND_LABEL');
  // In these menus only while a document is read, not written; the same rows are in Tools and Insert for the rest.
  const READING = ['doc/File/Word count', 'doc/View/Read aloud', 'doc/Edit/Comment'];
  const menus = Object.entries(MENUS).flatMap(([place, [p, start]]) => menusOf(p, start ?? ((f) => constOf(f, 'menus'))).map((r) => [place, r.at, r.name, r.keys.join(', '), ...(r.may ? [1] : [])])).filter(([place, at, name]) => !READING.includes([place, ...at, name].join('/')));
  const shortcuts = Object.entries(keys.SHORTCUTS).map(([k, s]) => [k, s.label, s.keys, (s.mac ?? []), s.places.map((x) => keys.PLACES[x].title)]);
  const data = {
    add, apps, kinds: Object.entries(kinds), menus, settings: settings(), classSettings: classSettings(), shortcuts,
    games: mini.MINI_GAMES.map((g) => [g.k, g.name, g.line, (g.words ?? []).join(', '), g.about ?? '']),
    imports: IMPORT_TYPES.map((t) => [t.kind, t.label]),
    styles: valueOf('src/components/LessonStylePicker.tsx', 'STYLES').map((s) => s.label),
    goto: c.ADD_GOTO.map((g) => [g.id, g.host, g.name, g.line, g.words.join(', ')]),
  };
  await vite.close();
  const line = (v) => JSON.stringify(v);
  return `// Made by scripts/schwa-known.mjs from the app’s own lists. Don’t change it here: run \`npm run schwa\`.\nexport const DATA = {\n${Object.entries(data).map(([k, rows]) => `  ${k}: [\n${rows.map((r) => `    ${line(r)},`).join('\n')}\n  ],`).join('\n')}\n};\n`;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { writeFileSync(path.join(root, OUT), await known()); console.log(`${OUT} is up to date.`); process.exit(0); }
