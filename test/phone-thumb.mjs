// One hand, one thumb: on a phone everything pressed has 44 px, a thumb's slip does nothing that can't be taken back, and
// nothing covers anything else that is pressed. Real touches, by CDP. Journeys of test/smoke.mjs. PHONE_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';
import { device as phone } from './phone-teacher.mjs';
import { seedPeople } from './people-seed.mjs';
import { learner as learnersPhone } from './phone-learner.mjs';

// The phone in use, so that a journey that fails leaves a picture of it.
let now = null;
const device = async (...a) => (now = await phone(...a)), learner = async (...a) => { const x = await learnersPhone(...a); now = x.f; return x; };
const seen = (name, run) => async (...a) => { try { await run(...a); } catch (e) { if (process.env.PHONE_SHOTS) await now?.screenshot({ path: `${process.env.PHONE_SHOTS}/fail-${name}.png` }).catch(() => {}); throw e; } };

const WAIT = Number(process.env.PHONE_WAIT) || 20000;
const until = async (p, what, f, ms = WAIT) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(120)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const pic = async (p, name) => { if (process.env.PHONE_SHOTS) { await p.waitForTimeout(350); await p.screenshot({ path: `${process.env.PHONE_SHOTS}/${name}.png` }); } };
const put = (p, docs) => p.evaluate((docs) => { const fs = JSON.parse(localStorage.mockfs); for (const [k, v] of Object.entries(docs)) fs[k] = { ...fs[k], ...v }; localStorage.mockfs = JSON.stringify(fs); }, docs);
const middle = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
/** A finger rests on something, and is lifted. */
const hold = async (p, l, ms = 750) => { const [x, y] = await middle(l), c = await p.context().newCDPSession(p), T = (type) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); await T('touchStart'); await p.waitForTimeout(ms); await T('touchEnd'); await c.detach(); await p.waitForTimeout(350); };
/** What can't be pressed 21 px from its middle, each way: where a finger lands. Half off the screen or under a bar doesn't count. */
const small = (p, where) => p.locator(where).evaluateAll((all) => all.flatMap((e) => {
  const r = e.getBoundingClientRect(); if (r.width < 2 || e.disabled || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return [];
  const x = r.left + r.width / 2, y = r.top + r.height / 2, own = (a, b) => { const t = document.elementFromPoint(a, b); return !!t && (e.contains(t) || t.closest('label')?.contains(e)); };
  if (y < 22 || y > innerHeight - 22 || x < 22 || x > innerWidth - 22 || !own(x, y)) return [];
  const w = r.width >= 43.5 || (own(x - 21, y) && own(x + 21, y)), h = r.height >= 43.5 || (own(x, y - 21) && own(x, y + 21));
  return w && h ? [] : [`${(e.getAttribute('aria-label') || e.innerText || e.className).trim().slice(0, 40)} ${Math.round(r.width)}×${Math.round(r.height)}`];
}));
const room = async (p, where, what) => assert.deepEqual(await small(p, where), [], `${what}: too small for a finger`);
const PRESS = (box) => ['button', 'a[href]', 'input', 'select', 'textarea', '[role=tab]', '[role=radio]', '[role=switch]'].map((q) => `${box} ${q}`).join(', ');

async function windows(s, BASE) {
  const f = await device(s, 390, 844), w = f.locator('.wn').last();
  const look = async (what) => {
    await w.waitFor(); await f.waitForTimeout(450); await pic(f, `window-${what.replace(/\W+/g, '-')}`);
    for (let i = 0; i < 6; i++) { await room(f, PRESS('.wn'), what); if (!(await w.locator('.wn-body').evaluate((b) => { const was = b.scrollTop; b.scrollTop += b.clientHeight * .7; return b.scrollTop - was > 5; }))) break; await f.waitForTimeout(150); }
    const foot = await w.locator('.wn-foot').evaluate((e) => { const main = e.querySelector('.btn.primary').getBoundingClientRect(), all = [...e.querySelectorAll('.btn')].map((b) => b.getBoundingClientRect()), css = getComputedStyle(e); return Math.round(e.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - all.reduce((n, r) => n + r.width, 0) - 8 * (all.length - 1)) + (main.width < 160 ? 1000 : 0); });
    assert.ok(Math.abs(foot) < 3, `${what}: the main button leaves ${foot} px beside it`);
    await w.locator('.win-x, [aria-label^="Close"]').first().tap(); await w.waitFor({ state: 'detached' });
  };
  await f.goto(`${BASE}/classes`); await f.getByRole('button', { name: 'Make a class' }).first().tap(); await look('Make a class');
  await f.goto(`${BASE}/timetable`); await f.locator('.pho-main').tap(); await look('Add to Calendar');
  await f.goto(`${BASE}/my-files?show=files`); await f.locator('.pho-main').tap(); await f.getByRole('menuitem', { name: /^(New folder|Folder)$/ }).tap(); await look('A new folder');
  await f.context().close();
}

export const phoneThumbJourneys = {
  'A thumb on a phone: Close, the buttons at the foot and the choices of a window': seen('windows', windows),
};
