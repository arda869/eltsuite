// Faults a learner met on an old phone, and a new PIN for a learner who chose their own: journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const until = async (p, what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) if (await f().catch(() => false)) return; assert.fail(what); };
const pic = async (p, name) => { if (process.env.SMOKE_SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.SMOKE_SHOTS}/${name}.png` }); } };
const read = (p, path) => p.evaluate((k) => JSON.parse(localStorage.mockfs)[k], path);
const change = (p, path, d) => p.evaluate(async ([path, d]) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, path), d); }, [path, d]);
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
/** A device of its own, with everything as it is now in the class. `as`: who is signed in there; '' for nobody. */
const device = async (s, BASE, kind, as) => {
  const ctx = await s.ctx.browser().newContext({ storageState: await s.ctx.storageState(), ...kind }), p = await ctx.newPage(); p.setDefaultTimeout(30000);
  if (as) { await p.goto(`${BASE}/dev.html?as=${as}`); await p.waitForFunction(() => window.__mockDone && !!sessionStorage.getItem('mockuid')); await p.evaluate(() => sessionStorage.setItem(`ll.pictureLater:${sessionStorage.mockuid}`, '1')); }
  return p;
};
const calm = async (p) => { await p.getByRole('button', { name: 'Later', exact: true }).tap({ timeout: 2500 }).catch(() => {}); };

// A learner who chose their own PIN forgets it: the teacher gives a new one, never sees the old one, and the learner is told.
async function newPin(s, BASE, axe) {
  const { p, demo: d } = s, C = `classes/${d.classId}`;
  const { learnerId, uid, code } = await p.evaluate(({ C }) => {
    const fs = JSON.parse(localStorage.mockfs), users = JSON.parse(localStorage.mockauth), [path, mia] = Object.entries(fs).find(([k, v]) => /^users\/[^/]+$/.test(k) && v.role === 'learner' && v.displayName === 'Mia Chan'), uid = path.slice(6);
    fs[C].name = 'B1 Evening'; fs[`${C}/secrets/${mia.learnerId}`] = { own: true, kind: 'pin', at: Date.now() }; users[uid].password = `${fs[C].classCode}#4826`;
    for (const v of Object.values(fs)) if (v.title === 'Pack test') v.title = 'Around the world';
    localStorage.mockfs = JSON.stringify(fs); localStorage.mockauth = JSON.stringify(users); return { learnerId: mia.learnerId, uid, code: fs[C].classCode };
  }, { C });
  const T = await device(s, BASE, DESK, 'teacher'); await T.goto(`${BASE}/class/${d.classId}?tab=learners`);
  const row = T.locator('.lr-row', { hasText: 'Mia Chan' }); await row.getByText('Own PIN').waitFor(); await row.getByRole('button', { name: 'More for Mia Chan' }).click();
  const give = T.getByRole('menuitem', { name: /^Give a new PIN/ }); await give.waitFor(); assert.ok(await give.isEnabled(), 'a new PIN can’t be given'); await pic(T, 'pin-1-teacher-menu');
  await give.click(); const sure = T.getByText('The PIN that Mia chose will stop working. We’ll tell Mia that you gave them a new PIN, and they can choose their own again.'); await sure.waitFor(); await axe(T, 'A new PIN for a learner who chose their own'); await pic(T, 'pin-2-confirm');
  assert.equal((await read(T, `${C}/secrets/${learnerId}`)).own, true, 'it changed before the teacher said so'); await T.getByRole('button', { name: 'Give a new PIN', exact: true }).click();
  await row.locator('.lr-pin b').waitFor(); const pin = (await row.locator('.lr-pin b').innerText()).trim(); assert.match(pin, /^\d{4}$/); await pic(T, 'pin-3-new-pin');
  assert.deepEqual(await read(T, `${C}/secrets/${learnerId}`), { pin }); assert.ok((await read(T, `users/${uid}`)).newPin, 'the learner isn’t told'); assert.doesNotMatch(await T.locator('body').innerText(), /4826/);
  // A phone with the class as it is now: the old PIN is refused, and the new one opens the class.
  const ctx = await s.ctx.browser().newContext({ storageState: await T.context().storageState(), ...PHONE }), f = await ctx.newPage(); f.setDefaultTimeout(30000); await T.context().close();
  await f.goto(`${BASE}/join?code=${code}`); await f.getByLabel('Your name').fill('Mia Chan'); await f.getByLabel('PIN digit 1').fill('4826'); await f.getByRole('button', { name: 'Join', exact: true }).tap();
  await f.getByRole('alert').getByText('We couldn’t sign you in.').waitFor(); await f.reload(); await f.getByLabel('Your name').fill('Mia Chan'); await f.getByLabel('PIN digit 1').fill(pin); await pic(f, 'pin-4-sign-in'); await f.getByRole('button', { name: 'Join', exact: true }).tap();
  const line = f.locator('.new-pin'); await line.getByText('Your teacher gave you a new PIN.').waitFor(); await calm(f); await axe(f, 'A learner with a new PIN from the teacher'); await pic(f, 'pin-5-learner-told');
  assert.ok(await f.evaluate(() => document.documentElement.scrollWidth) <= 391, 'the line is too wide for a phone');
  await line.getByRole('button', { name: 'Choose my own PIN' }).tap(); const w = f.getByRole('dialog', { name: 'Change how I sign in' }); await w.getByText('If you forget it, your teacher can give you a new PIN.', { exact: false }).waitFor();
  await w.getByLabel('Your current PIN or password').fill(pin); await w.getByLabel('New PIN (4 numbers)').fill('7391'); await w.getByLabel('Type it again').fill('7391'); await pic(f, 'pin-6-own-again'); await w.getByRole('button', { name: 'Save', exact: true }).tap();
  await w.getByText('Done. Next time, sign in with your new PIN.').waitFor(); await w.getByRole('button', { name: 'Done', exact: true }).tap(); await line.waitFor({ state: 'detached' });
  assert.equal((await read(f, `${C}/secrets/${learnerId}`)).own, true); assert.ok(!(await read(f, `users/${uid}`)).newPin); await ctx.close();
}

export const learnerFaultJourneys = {
  'Learner faults: a teacher gives a new PIN to a learner who chose their own, and the learner is told': newPin,
};
