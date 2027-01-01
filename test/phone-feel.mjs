// How a phone feels under a finger, with motion on: what is pressed goes in a little, what is let go of goes on at the finger's
// speed, it gives a little where there is nothing more, and what is still moving can be taken hold of. Real touches, by CDP.
// Journeys of test/smoke.mjs. What the numbers are is in test/spring.test.mjs.
import assert from 'node:assert/strict';
import { cards, learner } from './phone-learner.mjs';
import { seedPeople } from './people-seed.mjs';
import { sent } from './surveys-results-ui.mjs';

const until = async (p, what, f, ms = 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(60)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
/** In the page before anything else. `slow`: how many times longer what glides takes, so there is time to catch it however busy the
    computer is; `glides`: how long each would have taken. */
export const watch = () => {
  window.slow = 1; window.glides = [];
  const animate = Element.prototype.animate, later = window.setTimeout;
  let next = 0;
  Element.prototype.animate = function (f, o) {
    if (o?.fill !== 'forwards') return animate.call(this, f, o);
    window.glides.push({ ms: o.duration, on: this.className, from: f[0], to: f.at(-1) }); next = window.slow;
    return animate.call(this, f, { ...o, duration: o.duration * window.slow });
  };
  // A glide's own timer, for a page that plays nothing, is set just after it.
  window.setTimeout = (f, ms, ...a) => { const by = next || 1; next = 0; return later(f, ms * by, ...a); };
};
/** One finger. Each touch says when it was, so a busy computer doesn't make a quick finger a slow one. */
export async function finger(p) {
  const c = await p.context().newCDPSession(p);
  let when = Date.now() / 1000, at = [0, 0];
  const send = (type, ms, points) => c.send('Input.dispatchTouchEvent', { type, touchPoints: points ?? [{ x: at[0], y: at[1], id: 1 }], timestamp: (when += ms / 1000) });
  const me = {
    down: async (x, y) => { when = Math.max(when, Date.now() / 1000); at = [x, y]; await send('touchStart', 0); return me; },
    /** By (dx, dy), in `ms`. */
    by: async (dx, dy, ms = 160, n = 8) => { const [x, y] = at; for (let i = 1; i <= n; i++) { at = [x + (dx * i) / n, y + (dy * i) / n]; await send('touchMove', ms / n); await p.waitForTimeout(8); } return me; },
    rest: async (ms) => { when += ms / 1000; return me; },
    up: async (ms = 8) => { await send('touchEnd', ms, []); return me; },
    /** The phone takes the touch for itself. */
    lost: async () => { await send('touchCancel', 8, []); return me; },
  };
  return me;
}
const slow = (p, by) => p.evaluate((n) => { window.slow = n; window.glides.length = 0; }, by), glides = (p) => p.evaluate(() => window.glides);
const top = (l) => l.evaluate((e) => e.getBoundingClientRect().top), left = (l) => l.evaluate((e) => e.getBoundingClientRect().left);

export async function teacher(s, height = 932) {
  const kept = await s.p.evaluate(() => [{ ...localStorage }, { ...sessionStorage }]);
  // Tall enough for a lesson’s whole menu: where a menu scrolls, a pull scrolls it first.
  const ctx = await s.ctx.browser().newContext({ viewport: { width: 390, height }, hasTouch: true, isMobile: true, reducedMotion: 'no-preference' });
  await ctx.addInitScript(([l, x]) => { if (sessionStorage.copied) return; sessionStorage.copied = '1'; for (const k in l) localStorage.setItem(k, l[k]); for (const k in x) sessionStorage.setItem(k, x[k]); }, kept);
  await ctx.addInitScript(watch);
  const p = await ctx.newPage(); p.on('pageerror', (e) => s.errors.push(`Crash: ${e.message}`)); p.setDefaultTimeout(30000);
  return p;
}

async function sheets(s, BASE) {
  const p = await teacher(s, 1100), f = await finger(p), cls = `/class/${s.demo.classId}`, sheet = p.locator('.ctx-sheet'), steps = () => p.evaluate(() => [history.length, history.state?.win ?? 0]);
  const row = p.locator('.cw-row').filter({ has: p.getByRole('button', { name: /^More for (?!the topic)/ }) }).first(), more = row.getByRole('button', { name: /^More for/ });
  await p.goto(`${BASE}/classes`); await p.locator(`a[href="${cls}"]`).first().tap(); await row.waitFor(); await p.waitForTimeout(600);

  // Pressed: a few px smaller, and as it was once let go.
  const b = await more.boundingBox(), size = () => more.evaluate((e) => Number(getComputedStyle(e).scale) || 1);
  await f.down(b.x + b.width / 2, b.y + b.height / 2); await until(p, 'a button under a finger stays its size', async () => { const n = await size(); return (n >= 0.984 && n < 0.995) || n; });
  await f.up(); await sheet.waitFor(); await until(p, 'it stays pressed', async () => (await size()) === 1);
  const open = async () => { if (!(await sheet.count())) await more.tap(); await sheet.waitFor(); await until(p, 'the sheet is still coming', () => sheet.evaluate((e) => !e.getAnimations().length)); };
  await open(); const home = await top(sheet), foot = () => sheet.evaluate((e) => innerHeight - e.getBoundingClientRect().bottom), was = await steps();

  // Pulled up it gives a little, less and less, with its own colour under it, and goes back.
  await f.down(195, home + 14); await f.by(0, -100, 300); const some = home - (await top(sheet)); await f.by(0, -300, 600); const all = home - (await top(sheet));
  assert.ok(some > 10 && some < 60 && all > some && all < some * 2.5, `pulled up, it gives ${some}, then ${all}`); assert.ok(Math.abs((await foot()) - all) < 1);
  assert.match(await sheet.evaluate((e) => getComputedStyle(e).boxShadow), /96px/, 'the page shows under it');
  await f.up(); await until(p, 'it doesn’t go back', async () => Math.abs((await top(sheet)) - home) < 1); await until(p, 'its colour stays under it', () => sheet.evaluate((e) => !e.style.boxShadow));

  // Let go on its way down, then caught: it is where it was, and nothing has closed. Pulled back up it stays open.
  await slow(p, 25);
  await f.down(195, home + 14); await f.by(0, 140, 90); await f.up(); await p.waitForTimeout(250);
  const y = await top(sheet); await f.down(195, y + 14); const caught = await top(sheet); await p.waitForTimeout(300);
  assert.ok(caught > home + 100 && caught < 928, `it is at ${caught}, from ${home}`); assert.ok(Math.abs((await top(sheet)) - caught) < 1, 'it goes on under the finger');
  await f.by(0, home - caught + 30, 400); await f.rest(200); await slow(p, 1); await f.up(200);
  await until(p, 'caught, it doesn’t come back', async () => Math.abs((await top(sheet)) - home) < 1); await p.waitForTimeout(700);
  assert.equal(await sheet.count(), 1, 'it closed all the same'); assert.deepEqual(await steps(), was, 'the phone’s Back has changed'); assert.equal(await sheet.getAttribute('data-at-once'), null);
  assert.ok(await sheet.getByRole('menuitem').first().isEnabled());
  // Caught and let go again, it closes: once.
  await slow(p, 25); await f.down(195, home + 14); await f.by(0, 220, 120); await f.up(); await p.waitForTimeout(150); await f.down(195, (await top(sheet)) + 14); await f.rest(150); await slow(p, 1); await f.up(100);
  await sheet.waitFor({ state: 'detached' }); assert.equal(new URL(p.url()).pathname, cls);

  // Caught while it opens: it comes on when it is let go, and a tap in it counts.
  await p.evaluate(() => { const st = document.createElement('style'); st.id = 'slowly'; st.textContent = 'html:root .ctx-menu.ctx-sheet { animation-duration: 4s !important; }'; document.head.append(st); });
  await more.tap(); await sheet.waitFor(); await until(p, 'it doesn’t come', async () => (await top(sheet)) < 800);
  await f.down(195, (await top(sheet)) + 14); const at = await top(sheet); await p.waitForTimeout(200); assert.ok(Math.abs((await top(sheet)) - at) < 1, 'it comes on under the finger'); await f.up(200);
  await until(p, 'it doesn’t come on', async () => Math.abs((await top(sheet)) - home) < 1); await p.evaluate(() => document.getElementById('slowly').remove());
  await p.goBack(); await sheet.waitFor({ state: 'detached' }); assert.equal(new URL(p.url()).pathname, cls, 'one Back closes the sheet, and only that');

  // A quick finger is quicker than a slow one.
  const took = async (dy, ms, rest) => { await open(); await slow(p, 1); await f.down(195, home + 14); await f.by(0, dy, ms); if (rest) await f.rest(rest); await f.up(rest || 8); await sheet.waitFor({ state: 'detached' }); return (await glides(p)).filter((g) => /ctx-sheet/.test(g.on)).at(-1).ms; };
  const quick = await took(150, 40), calm = await took(150, 900, 300); assert.ok(quick < calm - 10 && calm <= 220, `flicked ${quick} ms, let go ${calm} ms`);

  // A row, caught on its way.
  const r = await row.boundingBox(), mid = r.y + r.height / 2, tray = p.locator('.row-swipe:visible'); await slow(p, 25);
  await f.down(300, mid); await f.by(-120, 0, 120); await f.up(); await p.waitForTimeout(200);
  await f.down(200, mid); const x = await left(row); await p.waitForTimeout(250); assert.ok(x < r.x - 40 && Math.abs((await left(row)) - x) < 4 /* and it is pressed */, `the row goes on under the finger (${x})`);
  await f.by(200, 0, 400); await slow(p, 1); await f.up(200); await tray.waitFor({ state: 'detached' }); assert.ok(Math.abs((await left(row)) - r.x) < 1);
  assert.equal(new URL(p.url()).pathname, cls, 'a row that was caught opened its lesson');

  // The end of a card whose link is stretched over it is the link, though the card is pressed.
  await p.goto(`${BASE}/classes`); const card = p.locator('.ch-card').filter({ has: p.locator(`h2 a[href="${cls}"]`) }).first(); await card.waitFor(); await p.waitForTimeout(500);
  const k = await card.boundingBox(); await f.down(k.x + k.width - 14, k.y + 20); await until(p, 'the card isn’t pressed', async () => { const n = await card.evaluate((e) => Number(getComputedStyle(e).scale) || 1); return (n > 0.99 && n < 1) || n; });
  await f.up(100); await p.waitForURL(`**${cls}`); await row.waitFor(); await p.waitForTimeout(600);

  // Sliding into a lesson: Back doesn't wait for it, and one Back is one page.
  await p.evaluate(() => { const st = document.createElement('style'); st.textContent = '::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation-duration: 6s !important; }'; document.head.append(st); });
  const sliding = () => p.evaluate(() => document.documentElement.dataset.slide ?? '');
  await row.locator('a[href*="/lesson/"]').first().tap(); await until(p, 'the lesson doesn’t slide in', async () => (await sliding()) === 'in' && /\/lesson\//.test(p.url())); await p.waitForTimeout(400);
  await p.evaluate(() => history.back()); await until(p, 'Back waits for the slide', async () => (await sliding()) === 'back', 3000); await row.waitFor();
  await p.waitForTimeout(300); await f.down(195, 600); assert.equal(await sliding(), '', 'a finger waits for the slide'); await f.up(); assert.equal(new URL(p.url()).pathname, cls);
  await p.context().close();
}

/** Pulled on past the end, everything that scrolls gives a little. An iPhone does this by itself; here it is ours. */
async function ends(s, BASE) {
  const d = await seedPeople(s.p, BASE);
  await s.p.evaluate(async (id) => {
    const { sendMsg } = await import('/src/lib/chat.ts'), { doc, getDoc } = await import('/test/mock/firestore.ts');
    for (let i = 0; i < 24; i++) await sendMsg({ id, ...(await getDoc(doc({}, 'chats', id))).data() }, { key: 't-lena', name: 'Lena Park', role: 'teacher' }, { text: `Line ${i} of a long chat`, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: `Line ${i} of a long chat` }] }] }, blocks: 0, mentions: [] });
  }, d.lenaChat);
  const p = await teacher(s), f = await finger(p), body = p.locator('.chat-body');
  await p.goto(`${BASE}/people?c=${d.lenaChat}`); await p.locator('.bub', { hasText: 'Line 23' }).waitFor(); await p.waitForTimeout(900);
  const gone = (l) => l.evaluate((e) => (parseFloat(getComputedStyle(e).translate.split(' ')[1]) || 0)), rest = (l, what) => until(p, what, () => l.evaluate((e) => !e.getAnimations().length && !e.style.translate && !e.style.clipPath && !e.style.boxShadow && !e.hasAttribute('data-gives')));
  const scrolled = () => body.evaluate((e) => Math.round(e.scrollHeight - e.clientHeight - e.scrollTop)), box = await body.boundingBox(), mid = box.y + box.height / 2;
  assert.ok(await scrolled() <= 1, 'the chat doesn’t start at its end');
  // Its end: less and less, never over the bar above, and the last message is where it was once let go.
  await f.down(195, mid); await f.by(0, -100, 300); const some = -(await gone(body)); await f.by(0, -200, 500); const all = -(await gone(body));
  assert.ok(some > 10 && some < 60 && all > some && all <= 80, `the end of a chat gives ${some}, then ${all}`); assert.ok(await scrolled() <= 1);
  assert.equal(await p.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.chat-body'), [195, box.y - 6]), false, 'it lies over the bar');
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/end-pulled.png` });
  // Back the other way it takes up what it gave, without a jump.
  await f.by(0, 60, 300); const less = -(await gone(body)); assert.ok(less > 0 && less < all, `back the other way: ${all}, then ${less}`);
  // Let go and caught on its way.
  await f.by(0, -60, 200); await slow(p, 25); await f.up(); await p.waitForTimeout(250); const on = await gone(body); await f.down(195, mid); const at = await gone(body); await p.waitForTimeout(250);
  assert.ok(at < -3 && Math.abs(at - on) < 6 && Math.abs((await gone(body)) - at) < 1, `caught at ${at}, from ${on}`); await slow(p, 1); await f.up(200); await rest(body, 'the chat doesn’t go back'); assert.ok(await scrolled() <= 1);
  // In the middle it only scrolls. Its start gives too.
  await body.evaluate((e) => { e.scrollTop = 300; }); await f.down(195, mid); await f.by(0, 80, 300); assert.equal(await gone(body), 0, 'it gives in the middle'); await f.up(300); await rest(body, 'something is left');
  await body.evaluate((e) => { e.scrollTop = 0; }); await p.waitForTimeout(300); await f.down(195, mid - 60); await f.by(0, 150, 300); assert.ok((await gone(body)) > 10, 'its start doesn’t give'); await f.up(300); await rest(body, 'its start doesn’t go back');
  // Sideways nothing gives.
  await f.down(150, mid); await f.by(90, 0, 300); await f.by(0, 120, 200); assert.equal(await gone(body), 0, 'it gives sideways'); await f.up(300);
  // A page, and one shorter than the screen.
  for (const path of ['/classes', '/files', '/settings']) {
    await p.goto(BASE + path); const page = p.locator('.page-frame').first(); await page.waitFor(); await p.waitForTimeout(900);
    await page.evaluate((e) => { e.scrollTop = e.scrollHeight; }); await p.waitForTimeout(200); const was = await p.url();
    await f.down(300, 560); await f.by(0, -160, 300); const gave = await gone(page); assert.ok(gave < -10, `${path} doesn’t give (${gave})`); await f.up(300); await rest(page, `${path} doesn’t go back`); assert.equal(p.url(), was);
  }
  // With less motion it stays still.
  await p.emulateMedia({ reducedMotion: 'reduce' }); const still = p.locator('.page-frame').first(); await f.down(300, 560); await f.by(0, -160, 300); assert.equal(await gone(still), 0); await f.up(300);
  await p.context().close();
}

async function cardsAndPictures(s, BASE) {
  const item = await cards(s), x = await learner(s, BASE), { f: p } = x, f = await finger(p); await x.ctx.addInitScript(watch);
  const card = p.locator('.st-fc-card > .fc'), pos = () => p.locator('.fcp-n').innerText();
  await p.goto(`${BASE}/learn/${item}`); await p.locator('.st-mode', { hasText: 'Flashcards' }).tap(); await card.waitFor(); await p.waitForTimeout(500);
  const home = await left(card);
  // Flicked away and caught: it was never sorted. Let go again, it goes, once.
  await slow(p, 25); await f.down(120, 300); await f.by(150, 0, 90); await f.up(); await p.waitForTimeout(200);
  await f.down(250, 300); const at = await left(card); await p.waitForTimeout(250); assert.ok(at > home + 80 && Math.abs((await left(card)) - at) < 1, `the card goes on under the finger (${at})`);
  await f.by(-(at - home) + 10, 0, 500); await slow(p, 1); await f.up(200); await until(p, 'the card doesn’t come back', async () => Math.abs((await left(card)) - home) < 1); await p.waitForTimeout(500);
  assert.equal(await pos(), '1 of 5', 'a card taken back was sorted'); assert.deepEqual(await p.locator('.st-sort-n').allInnerTexts(), ['0', '0']); assert.equal(await p.locator('.st-fc-card').getAttribute('data-going'), null);
  await f.down(120, 300); await f.by(180, 0, 90); await f.up(); await until(p, 'the card isn’t sorted', async () => (await pos()) === '2 of 5'); await p.waitForTimeout(500);
  assert.equal(await pos(), '2 of 5', 'it was sorted twice'); assert.deepEqual(await p.locator('.st-sort-n').allInnerTexts(), ['0', '1']);

  // A picture: nothing before the first, nothing smaller than all of it, and caught as it is pulled away.
  await x.open('pictures'); await p.locator('.task-frame .can-enlarge').first().tap(); const viewer = p.locator('.picture-viewer'), art = p.locator('.picture-viewer-art'); await viewer.waitFor(); await p.waitForTimeout(400);
  const px = await left(art); await f.down(100, 450); await f.by(100, 0, 200); const a = (await left(art)) - px; await f.by(150, 0, 300); const b = (await left(art)) - px; await f.up(150);
  assert.ok(a > 8 && b > a && b < 65 && b - a < a, `with nothing before it, the picture gives ${a}, then ${b}`); await until(p, 'it stays aside', async () => Math.abs((await left(art)) - px) < 1);
  const wide = await art.evaluate((e) => e.getBoundingClientRect().width); let least = 0;
  await x.touch([[[80, 450], [170, 450]], [[310, 450], [220, 450]]], { mid: async () => { least = await art.evaluate((e) => e.getBoundingClientRect().width); } });
  assert.ok(least < wide - 4 && least > wide * 0.89, `two fingers past the smallest: ${least} of ${wide}`); await until(p, 'it stays small', async () => Math.abs((await art.evaluate((e) => e.getBoundingClientRect().width)) - wide) < 1);
  await slow(p, 25); const y = await top(viewer); await f.down(200, 450); await f.by(0, 200, 120); await f.up(); await p.waitForTimeout(200); await f.down(200, 700); const far = await top(viewer); assert.ok(far > y + 100, `${far}`);
  await f.by(0, y - far + 10, 500); await slow(p, 1); await f.up(200); await until(p, 'the picture doesn’t come back', async () => Math.abs((await top(viewer)) - y) < 1); await p.waitForTimeout(500); assert.equal(await viewer.count(), 1, 'it closed all the same');
  await x.ctx.close();
}

/** A row, an answer and a question of a survey, moved by the handle: each goes on from under the finger to its new place. */
async function survey(s, BASE) {
  const { id } = await sent(s.p, BASE); await s.p.evaluate(async ([id, form]) => { const { adminDb: db } = await import('/test/mock/quiz-admin.ts'); await db.doc(`sharedDocs/${id}`).update({ survey: form }); }, [id, { v: 1, intro: '', layout: 'one', look: 'paper', art: 'mountain', anonymous: false, end: { title: 'Thank you', text: '' }, sections: [{ id: 's1', title: '', text: '', questions: [
    { id: 'a1', type: 'single', prompt: 'How was the speed?', options: ['Too slow', 'Just right', 'Too fast'] }, { id: 'a2', type: 'single', prompt: 'What helped you most?', options: ['Songs', 'Films'] }] }] }]);
  const p = await teacher(s), f = await finger(p); await p.goto(`${BASE}/doc/${id}`);
  const card = p.locator('.svc-card').first(), rows = card.locator('.svc-row'), words = () => rows.locator('textarea').evaluateAll((l) => l.map((e) => e.value)); await card.waitFor();
  await card.locator('.svc-prompt').tap(); await rows.nth(2).waitFor(); await p.waitForTimeout(500); await p.evaluate(() => document.activeElement?.blur()); await p.waitForTimeout(300);
  const take = async (row) => { const g = row.locator('.svc-grip').first(); await g.evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(200); const b = await g.boundingBox(); await f.down(b.x + b.width / 2, b.y + b.height / 2); };
  const high = (await rows.nth(1).boundingBox()).y - (await rows.nth(0).boundingBox()).y, ran = async () => (await glides(p)).filter((g) => /svc-row/.test(g.on));
  // Put down a little past the second: the row that now holds the words goes on, from where the finger left it.
  await slow(p, 1); await take(rows.nth(0)); await f.by(0, high * 1.3, 300); await f.rest(200); await f.up();
  await until(p, 'the first answer isn’t second', async () => { const w = await words(); return w.join() === 'Just right,Too slow,Too fast' || w; });
  const [one, ...rest] = await ran(); assert.equal(rest.length, 0, 'one row goes on, once'); assert.ok(Math.abs(parseFloat(one.from.translate.split(' ')[1]) - high * 0.3) < 6, `it goes on from under the finger: ${JSON.stringify(one.from)}, ${high}`); assert.match(one.to.translate, /^0(px)? 0(px)?$/);
  await until(p, 'something is left on a row', () => rows.evaluateAll((l) => l.every((e) => !e.style.transform && !e.getAnimations().length && !e.hasAttribute('data-svy-held'))));
  // Taken away by the phone, it goes back, and nothing is changed.
  await slow(p, 1); await take(rows.nth(2)); await f.by(0, -high * 1.4, 300); await f.lost();
  await until(p, 'it doesn’t go back', async () => (await ran()).length === 1); assert.deepEqual(await words(), ['Just right', 'Too slow', 'Too fast']);
}

export const phoneFeelJourneys = {
  'How a phone feels: an answer in a survey goes on to its place when it is put down': survey,
  'How a phone feels: a press, a sheet pulled up, and sheets, rows and pages caught on their way': sheets,
  'How a phone feels: the end of a chat, a page and a short page gives a little and goes back': ends,
  'How a phone feels: a card is taken back before it is sorted, and a picture gives a little': cardsAndPictures,
};
