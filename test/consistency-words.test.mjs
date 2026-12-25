// Same words and one chevron (CLAUDE.md, “How ELT Suite screens stay consistent”).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const files = [];
const walk = (dir) => { for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) walk(p); else if (/\.(tsx|ts|css)$/.test(n)) files.push(p); } };
walk('src');
const lines = files.flatMap((p) => readFileSync(p, 'utf8').split('\n').map((text, i) => ({ where: `${p}:${i + 1}`, text })));

test('menus use the drawn chevron, never a ▾ ▴ ▸ ⌄ character', () => {
  // Print bullets are not menus: the marker before a dictionary example (also on slides), a printed link and the bullets the PDF editor recognises.
  const allowed = /^src\/components\/Chevron\.tsx:|^src\/lib\/extras\.css:|^src\/lib\/worksheet\.ts:|^src\/slides\/units\.ts:|^src\/pdf\/edit\/blocks\.ts:/;
  const found = lines.filter((l) => /[▾▴▸⌄]/.test(l.text) && !allowed.test(l.where)).map((l) => l.where);
  assert.deepEqual(found, []);
});

test('views are called Screen, Paper and As a learner', () => {
  const words = /(["'`>])\s*(Digital|Learner preview|Learner view|Try learner preview|Worksheet: the lesson)\b/;
  const found = lines.filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l.text) && words.test(l.text)).map((l) => `${l.where} ${l.text.match(words)[2]}`);
  assert.deepEqual(found, []);
});

test('make, not create, in what teachers read', () => {
  // AI prompts are not shown to teachers; “Create my account” and “Create your account” stay.
  const words = /(?<=['"`>]\s?)Create(?= [a-z])(?! my account| your account| exactly)/;
  const found = lines.filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l.text) && words.test(l.text)).map((l) => l.where);
  assert.deepEqual(found, []);
});

test('dialogs ask with the app’s own confirmation, and no button says OK', () => {
  // These four guard leaving a page, which must be answered before the browser moves on.
  const guards = /^src\/resourceHub\/ResourceHubAdminPage\.tsx:|^src\/ai\/LessonAssistant\.tsx:|^src\/pages\/admin\/AiRoutingLab\.tsx:/;
  const confirms = lines.filter((l) => /(?<![\w.])(window\.)?confirm\(/.test(l.text) && !guards.test(l.where)).map((l) => l.where);
  assert.deepEqual(confirms, []);
  assert.deepEqual(lines.filter((l) => />\s*OK\s*</.test(l.text) || /label:\s*'OK'/.test(l.text)).map((l) => l.where), []);
});

test('every confirmation’s button names the action', () => {
  // ask() takes its button from the first word when no ok is given (VERBS in src/lib/ask.tsx), else says “Yes”.
  const verbs = /^(delete|remove|clear|leave|archive|stop sharing|stop being colleagues|hand in|send|start|finish|end|restore|reset|discard|sign out|give|replace)\b/i;
  const found = [];
  for (const p of files.filter((f) => /\.tsx?$/.test(f) && !f.endsWith('lib/ask.tsx'))) {
    const s = readFileSync(p, 'utf8');
    for (const m of s.matchAll(/(?<![\w.])ask\(\s*(['"`])/g)) {
      let i = m.index + m[0].length - 1, depth = 0, q = null, j = i;
      for (j = m.index + 4; j < s.length; j++) {
        const c = s[j];
        if (q) { if (c === '\\') j++; else if (c === q) q = null; }
        else if (c === "'" || c === '"' || c === '`') q = c;
        else if (c === '(') depth++;
        else if (c === ')') { if (!depth) break; depth--; }
      }
      const call = s.slice(i, j);
      const first = call.slice(1);
      if (!/\bok\s*:/.test(call) && !verbs.test(first)) found.push(`${p}:${s.slice(0, m.index).split('\n').length} ${first.slice(0, 50)}`);
    }
  }
  assert.deepEqual(found, []);
});
