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
  // Print bullets are not menus: the dictation example marker and a printed link.
  const allowed = /^src\/components\/Chevron\.tsx:|^src\/lib\/extras\.css:|^src\/lib\/worksheet\.ts:/;
  const found = lines.filter((l) => /[▾▴▸⌄]/.test(l.text) && !allowed.test(l.where)).map((l) => l.where);
  assert.deepEqual(found, []);
});

test('views are called Screen, Paper and As a learner', () => {
  const words = /(["'`>])\s*(Digital|Learner preview|Learner view|Try learner preview|Worksheet: the lesson)\b/;
  const found = lines.filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l.text) && words.test(l.text)).map((l) => `${l.where} ${l.text.match(words)[2]}`);
  assert.deepEqual(found, []);
});
