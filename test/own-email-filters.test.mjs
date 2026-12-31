// Who one of the owner's own emails goes to and when, as data and as words (functions/emails/filters.js, own-def.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanGroup, FIELDS, freshRule, holds, needsOf, saysGroup } from '../functions/emails/filters.js';
import { cleanPlan, EVENTS, ownDef, SAMPLES, saysPlan, wordsKey } from '../functions/emails/own-def.js';
import { cantPublish, cleanTemplate, leftOut, renderEmail } from '../functions/emails/render.js';
import { NEWS_UNLESS_SAID, wantsNews } from '../functions/emails/news-default.js';
import { fillOf, whyNot } from '../functions/emails/people.js';

const T = Date.UTC(2027, 2, 1), D = 864e5, all = (...of) => ({ q: 'all', of }), any = (...of) => ({ q: 'any', of }), none = (...of) => ({ q: 'none', of });
const bad = (w) => { throw Error(w); }, r = (f, op, n, u) => ({ f, op, ...(typeof n === 'string' ? { v: n } : n === undefined ? {} : { n }), ...(u ? { u } : {}) });

test('each filter', () => {
  const f = { joined: T - 10 * D, active: T - 40 * D, classes: 2, learners: 0, lessons: 5, taught: false, made: ['flash'], plan: 'free', org: null, tz: 'Europe/London' }, yes = (x) => holds(all(x), f, T);
  for (const x of [r('joined', 'within', 2, 'week'), r('joined', 'before', 9, 'day'), r('active', 'before', 1, 'month'), r('classes', 'least', 2), r('classes', 'most', 2), r('classes', 'is', 2), r('learners', 'is', 0), r('taught', 'no'), r('made', 'yes', 'flash'), r('made', 'no', 'pdf'), r('plan', 'is', 'free'), r('plan', 'not', 'ai'), r('org', 'none'), r('org', 'not', 'x'), r('tz', 'is', 'Europe/London')]) assert.ok(yes(x), JSON.stringify(x));
  for (const x of [r('joined', 'within', 1, 'week'), r('active', 'within', 30, 'day'), r('classes', 'least', 3), r('taught', 'yes'), r('made', 'yes', 'pdf'), r('org', 'any'), r('org', 'is', 'x'), r('tz', 'not', 'Europe/London')]) assert.ok(!yes(x), JSON.stringify(x));
  assert.ok(holds(all(), f, T), 'no filters: everybody');
});
test('groups inside groups', () => {
  const f = { classes: 0, plan: 'ai', org: 'h', joined: T - 5 * D };
  assert.ok(holds(all(r('classes', 'is', 0), any(r('plan', 'is', 'free'), r('org', 'is', 'h'))), f, T));
  assert.ok(!holds(all(r('classes', 'is', 0), none(r('plan', 'is', 'free'), r('org', 'is', 'h'))), f, T));
  assert.ok(holds(any(none(r('org', 'any')), all(r('plan', 'is', 'ai'), r('joined', 'before', 4, 'day'))), f, T));
});
test('what we don’t hold never brings a teacher in, not even through “none of these”', () => {
  const f = { classes: 1, tz: null };
  assert.ok(!holds(all(r('tz', 'is', 'Asia/Tokyo')), f, T)); assert.ok(!holds(all(r('tz', 'not', 'Asia/Tokyo')), f, T)); assert.ok(!holds(none(r('tz', 'is', 'Asia/Tokyo')), f, T)); assert.ok(!holds(none(r('active', 'within', 3, 'day')), f, T));
  assert.ok(holds(any(r('tz', 'is', 'Asia/Tokyo'), r('classes', 'is', 1)), f, T), 'something else we do know still can');
});
test('only filters get in', () => {
  for (const g of [{ q: 'xor', of: [] }, all({ f: 'country', op: 'is', v: 'Spain' }), all({ f: '__proto__', op: 'is' }), all(r('joined', 'least', 3)), all(r('joined', 'within', 0, 'day')), all(r('classes', 'least', -1)), all(r('plan', 'is', 'gold')), all(r('org', 'is', '')), all(all()), all(all(all(all(r('taught', 'no')))))]) assert.throws(() => cleanGroup(g, bad), undefined, JSON.stringify(g));
  assert.throws(() => cleanGroup(all(...Array(31).fill(r('taught', 'no'))), bad), /30/);
  assert.deepEqual(cleanGroup(all({ ...r('classes', 'is', 0), x: 1, u: 'day' }), bad), all(r('classes', 'is', 0)));
  for (const f of FIELDS) { assert.ok(cleanGroup(all(freshRule(f.k)), bad, { draft: true }), f.k); assert.ok(needsOf(all(freshRule(f.k))).size === 1); assert.ok(!/country|live/i.test(f.label) || f.k === 'taught'); }
});
test('read as sentences', () => {
  assert.equal(saysGroup(all(r('classes', 'is', 0), r('joined', 'before', 3, 'day'))), 'have no classes, and joined more than 3 days ago');
  assert.equal(saysGroup(all(r('taught', 'no'), any(r('plan', 'is', 'free'), r('org', 'is', 'h'))), { h: 'Harbour English' }), 'have never taught a lesson live, and (have the Free plan, or are at Harbour English)');
  assert.equal(saysGroup(none(r('org', 'any'), r('made', 'yes', 'flash'))), 'match none of these: are in an organisation; have made a flashcard set');
  assert.deepEqual(saysPlan(SAMPLES[0].plan, { titles: { a: 'Make your first class', b: 'Try a ready-made lesson' } }), ['When a teacher joins ELT Suite, and they have no classes', 'Wait 3 days, then send “Make your first class”, only if this is still true', 'Wait 7 days, then send “Try a ready-made lesson”, only if this is still true'].map((x) => x.replace(' ELT Suite,', ',')));
  for (const e of EVENTS) assert.match(saysPlan({ ...SAMPLES[0].plan, when: { k: 'event', e: e.k, n: 1 } })[0], /^When a teacher/);
  assert.match(saysPlan({ ...SAMPLES[2].plan })[0], /^Once, when you start it, to every teacher$/);
});
test('plans', () => {
  const s = (o = {}) => ({ id: 'a', n: 0, u: 'day', still: true, ...o }), p = (o) => cleanPlan({ who: all(), when: { k: 'now' }, steps: [s()], ...o }, bad);
  for (const o of [{ steps: [] }, { steps: Array.from({ length: 9 }, (_, i) => s({ id: 'a' + i })) }, { steps: [s(), s()] }, { steps: [s({ id: '../x' })] }, { when: { k: 'event', e: 'constructor' } }, { when: { k: 'event', e: 'quiet', n: 0 } }, { when: { k: 'at', at: 'x' } }]) assert.throws(() => p(o), undefined, JSON.stringify(o));
  assert.deepEqual(p({ steps: [s({ n: -4, u: 'year', still: undefined, only: { q: 'all', of: [] }, x: 1 })] }).steps, [s()]);
});
test('every one of these emails has its link to stop, and the examples can be published', () => {
  const def = ownDef(wordsKey('x', 'a'));
  for (const x of SAMPLES) for (const [k, t] of Object.entries(x.words)) { assert.equal(cantPublish(def, cleanTemplate(def, t)), '', x.id + k); assert.throws(() => assert.equal(cantPublish(def, { ...t, blocks: t.blocks.filter((b) => b.type !== 'footer') }), ''), /Stop these emails/); }
  const t = SAMPLES[0].words.a, ctx = { ...fillOf({ displayName: '<b>Mia</b> Lee' }, {}, ''), links: { ...def.examples[0].links, stop: '' } }, mail = renderEmail(t, ctx);
  assert.ok(!mail.html.includes('<b>Mia</b>')); assert.equal(leftOut(def.must, { ...ctx, links: { stop: 'https://eltsuite.com/news/stop?u=1&k=2&e=3' } }, mail).length, 1);
  const hidden = { ...t, blocks: t.blocks.map((b) => (b.type === 'footer' ? { ...b, when: { rules: [{ k: 'hasClass', op: 'yes' }] } } : b)) }; assert.match(cantPublish(def, hidden), /can’t work without/);
});
test('only teachers who said yes, with an account that is open and an address that is theirs', () => {
  assert.equal(NEWS_UNLESS_SAID, false, 'the owner decides this: change the Trust pages and the Settings words with it');
  const me = { role: 'teacher', news: { on: true } }, login = { email: 'a@x.example', emailVerified: true };
  assert.equal(whyNot(me, null, login), '');
  for (const [p, a, l, w] of [[{ ...me, role: 'learner' }, null, login, 'gone'], [null, null, login, 'gone'], [me, { suspended: true }, login, 'paused'], [me, { deletionRequested: true }, login, 'paused'], [me, null, null, 'gone'], [me, null, { ...login, disabled: true }, 'gone'], [me, null, { ...login, emailVerified: false }, 'unconfirmed'], [me, null, { ...login, email: 'x@learners.lesson-lit.firebaseapp.com' }, 'unconfirmed'], [{ role: 'teacher' }, null, login, 'news'], [{ ...me, news: { on: false } }, null, login, 'news']]) assert.equal(whyNot(p, a, l), w);
  assert.equal(wantsNews({ news: { on: 'yes' } }), false);
});
