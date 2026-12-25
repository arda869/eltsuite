// Every row of every menu follows the house wording (CLAUDE.md), and one action has one name and one icon.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import ts from 'typescript';

const rows = [];
const texts = (n) =>
  ts.isStringLiteralLike(n) ? [n.text]
  : ts.isConditionalExpression(n) ? [...texts(n.whenTrue), ...texts(n.whenFalse)]
  : ts.isTemplateExpression(n) ? [n.head.text + n.templateSpans.map((x) => '{}' + x.literal.text).join('')]
  : ts.isParenthesizedExpression(n) ? texts(n.expression) : [];
const read = (path) => {
  const source = readFileSync(path, 'utf8');
  if (!/onClick:|run:/.test(source)) return;
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (n) => {
    if (ts.isObjectLiteralExpression(n)) {
      const of = (k) => n.properties.find((x) => x.name?.getText().replace(/['"]/g, '') === k)?.initializer;
      const label = of('label');
      const click = n.properties.some((x) => x.name?.getText() === 'onClick'), run = n.properties.some((x) => x.name?.getText() === 'run');
      if (label && (click || run)) {
        const at = `${path}:${file.getLineAndCharacterOfPosition(n.getStart()).line + 1}`, icon = of('icon');
        for (const text of texts(label)) rows.push({ text, at, click, icon: icon && ts.isStringLiteralLike(icon) ? icon.text : '', hints: of('hint') ? texts(of('hint')) : [] });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(file);
};
const walk = (dir) => { for (const f of readdirSync(dir, { withFileTypes: true })) f.isDirectory() ? walk(`${dir}/${f.name}`) : /\.tsx?$/.test(f.name) && read(`${dir}/${f.name}`); };
walk('src');
const none = (bad, why) => assert.deepEqual(bad.map((r) => `${r.at} “${r.text}”`), [], why);

test('the menus are read', () => {
  assert.ok(rows.length > 700, `${rows.length} rows`);
  for (const text of ['Rename', 'Move to…', 'Split here', 'Open the link']) assert.ok(rows.some((r) => r.text === text), text);
});

test('rows follow the house wording', () => {
  none(rows.filter((r) => /\.\.\.|'/.test(r.text)), 'The ellipsis is … and quotes are curly.');
  none(rows.filter((r) => /!|[▾▴▸]/.test(r.text)), 'No exclamation marks or typed chevrons.');
  none(rows.filter((r) => /^(Create|OK|Submit|Click here)\b/.test(r.text)), 'Make, not create; a row says what happens.');
  none(rows.filter((r) => /\b(students?|users?|customers?|members?)\b/i.test(r.text)), 'Learners and teachers.');
  none(rows.filter((r) => /\b(color|center|organization|favorite)\b/i.test(r.text)), 'British English.');
});

// The same work has one name. Left: names that were in use for it. Right: the one to use.
const ONE_NAME = [
  [/^(Rename|Rename the group)…$|^Change name/, 'Rename'],
  [/^Delete( \w+)?…$|^Delete the (folder|section|topic|page)$/, 'Delete, or Delete with the thing'],
  [/^Remove the star$|^Unstar$/, 'Remove star'],
  [/^Select everything$/, 'Select all'],
  [/^Share with a colleague/, 'Share…'],
  [/^Put its sound on a track$/, 'Detach the sound'],
  [/^Move to \{\}$/, 'one “Move to…”, with the places in its window'],
  [/^Open (it )?in a new window$/, 'Open in a new tab'],
  [/^(Write to|Message) \{\}$|^Send a message$/, 'Message'],
  [/^(Call|Phone|Video) \{\}$|^Call$|^Start a (video )?call$/, 'Audio call and Video call'],
  [/^(New|Add a) session$|^Add (one )?here$/, 'New session here'],
  [/^(Delete|Remove) (the )?session$/, 'Take out'],
  [/^(Unsave|Remove from saved)$/, 'Save and Remove from Saved'],
  [/^Add to (a )?class$/, 'Add to a class…'],
  [/^(Settings of the class|Edit the class|Class options)$/, 'Class settings'],
  [/^(Write to|Email) the class$/, 'Message the class'],
  [/^Paste (it )?(below|here after|behind)$/, 'Paste after'],
];
test('one name for one action', () => {
  for (const [old, now] of ONE_NAME) none(rows.filter((r) => old.test(r.text)), `Use: ${now}`);
});

// The owner's choices for the menus.
test('rows that were taken out stay out, and the ones asked for are there', () => {
  none(rows.filter((r) => r.click && /^(Back|Reload)$/.test(r.text)), 'The browser has these.');
  none(rows.filter((r) => r.at.includes('MediaArchive') && r.text === 'Cut'), 'My Files moves with “Move to…”; Ctrl+X still works.');
  for (const text of ['Paste after', 'New session here', 'Take out', 'Message', 'Audio call', 'Video call', 'Message the class', 'Class settings', 'Remove from Saved']) assert.ok(rows.some((r) => r.text === text), text);
});

test('one icon for one action in right-click and ••• menus', () => {
  const icons = new Map();
  for (const r of rows) if (r.click && r.icon) icons.set(r.text, (icons.get(r.text) ?? new Map()).set(r.icon, r.at));
  // The recording and video editors draw closing the gap in their own way.
  icons.delete('Delete and close the gap');
  assert.deepEqual([...icons].filter(([, i]) => i.size > 1).map(([text, i]) => [text, ...i.entries()].flat().join(' ')), []);
});

test('shortcuts beside a row come from keyHint, so they are right on a Mac and left out without a keyboard', () => {
  none(rows.filter((r) => r.hints.some((h) => /^(Ctrl|Cmd|⌘|Alt|Shift|Del|Delete|F\d)\b|⌘|^[A-Z?]$/.test(h))), 'Write keyHint(\'Mod+K\').');
});
