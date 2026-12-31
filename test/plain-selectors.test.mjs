// Rules that end in a list of names are written out as the page is built (scripts/plain-selectors.mjs), so that a phone
// doesn't try each of them on everything on the page. They must weigh the same, and few may be left that no name files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import postcss from 'postcss';
import { parts, plain, weight } from '../scripts/plain-selectors.mjs';
import config from '../postcss.config.mjs';

test('a list at the end is written out, one selector for each name', () => {
  assert.deepEqual(plain('html[data-phone] .card :is(.name, .note)'), ['html[data-phone] .card .name', 'html[data-phone] .card .note']);
  assert.deepEqual(plain(':is(.a, .b):hover::before'), ['.a:hover::before', '.b:hover::before']);
  assert.deepEqual(plain(':is(p, li):has(.x, .y)'), ['p:has(.x, .y)', 'li:has(.x, .y)']);
  // A tag in the same list as a class weighs as much as the class, there and here.
  assert.deepEqual(plain('.w :is(h3, .n)'), ['.w :where(h3):not(._)', '.w .n']);
  assert.deepEqual(plain('.w :where(.a, .b)'), ['.w :where(.a)', '.w :where(.b)']);
  // What a part of the list is inside of stays apart from what the list is inside of.
  assert.deepEqual(plain('.w :is(.a .b, .c .d)'), ['.w :is(.a .b)', '.w :is(.c .d)']);
});
test('what has a name already, or can’t be read, stays as it is written', () => {
  for (const s of ['.row:is(.a, .b)', '.w :is(.a, .b) .c', '.w :not(.a, .b)', '.a:is(:hover, :focus)', '.p :is(.a, .b:unheard-of)', '& :is(.a, .b)', '.a[title="x, :is(.y, .z)"]']) assert.deepEqual(plain(s), [s]);
});

const rules = [];
for (const f of readdirSync('src', { recursive: true })) if (f.endsWith('.css')) postcss.parse(readFileSync(`src/${f}`, 'utf8')).walkRules((r) => { if (!/keyframes/.test(r.parent.name ?? '')) rules.push(...r.selectors); });
test('every rule in the app weighs what it did', () => {
  let read = 0;
  for (const s of rules) {
    const out = plain(s), w = weight(s);
    if (out.length === 1 && out[0] === s) continue;
    read++;
    for (const x of out) assert.deepEqual(weight(x), w, `${s} → ${x}`);
  }
  assert.ok(read > 500, `${read} rules are written out`);
  assert.ok(config.plugins.some((p) => p.postcssPlugin === 'plain-selectors'), 'and the build does it');
});
test('few rules are tried on everything', () => {
  const last = (s) => { let d = 0, at = 0; for (let i = 0; i < s.length; i++) { if ('(['.includes(s[i])) d++; else if (')]'.includes(s[i])) d--; else if (!d && /[\s>+~]/.test(s[i])) at = i + 1; } return s.slice(at); };
  const filed = (s) => { const one = last(s), m = one.match(/^:(?:is|where)\((.*?)\)(?::not\([^)]*\)|:hover|:focus[\w-]*)*$/); if (m && parts(m[1]).length === 1) return filed(m[1]); return /[.#\[]|^[a-z]/i.test(one.replace(/\((?:[^()]|\([^()]*\))*\)/g, '')); };
  const all = rules.flatMap((s) => plain(s)).filter((s) => !filed(s));
  assert.ok(all.length < 520, `${all.length} rules have no name at their end. Give the last part of a new rule a class. Some: ${all.slice(-5).join(' | ')}`);
});
// The browser puts what all rules with :has() end in together, and whenever anything comes or goes on the page, everything
// that is one of those is styled again. One rule that ended in “span” did that to every span there is.
test('a rule with :has() earlier in it ends in a name of its own', () => {
  const last = (s) => { let d = 0, at = 0; for (let i = 0; i < s.length; i++) { if ('(['.includes(s[i])) d++; else if (')]'.includes(s[i])) d--; else if (!d && /[\s>+~]/.test(s[i])) at = i + 1; } return s.slice(at); };
  const bare = rules.flatMap((s) => plain(s)).filter((s) => { const one = last(s); return s.includes(':has(') && !one.includes(':has(') && /^(span|button|a|i|svg|li|div)\b|^\[aria-label/.test(one) && !/[.#]/.test(one.replace(/:not\([^)]*\)/g, '')); });
  // Only on paper, where nothing comes or goes.
  assert.deepEqual(bare.filter((s) => !/^\.pa-/.test(s)), []);
});
// data-held is on whatever a finger is on (src/components/longPress.ts). A rule that moved it would take a button from under the finger.
test('what a finger is on is styled in one place', () => {
  const bare = [];
  for (const f of readdirSync('src', { recursive: true })) if (f.endsWith('.css') && f !== 'motion.css') postcss.parse(readFileSync(`src/${f}`, 'utf8')).walkRules((r) => bare.push(...r.selectors.filter((s) => /(^|[\s>+~])\[data-held\]/.test(s)).map((s) => `${f}: ${s}`)));
  assert.deepEqual(bare, []);
});
