// A teacher's ordinary week with a survey: a long one written and scrolled, one changed after it was sent, a link, a reminder.
// Journeys of test/smoke.mjs, joined in surveys-ui.mjs.
import assert from 'node:assert/strict';
import { sent } from './surveys-results-ui.mjs';

const until = async (p, ok, what) => { for (let i = 0; i < 80; i++) { if (await ok()) return; await p.waitForTimeout(100); } throw Error(`Not so: ${what}`); };
const idOf = (p) => new URL(p.url()).pathname.split('/')[2];
const tab = (p, name) => p.locator('.sv-tabs').getByRole('tab', { name }).click();
const pic = (p, name) => (process.env.SMOKE_SHOT ? p.screenshot({ path: `${process.env.SMOKE_SHOT}-${name}.png` }) : null);
const blank = async (p, BASE) => { await p.goto(`${BASE}/surveys`); await p.getByRole('button', { name: /^Blank survey/ }).first().click(); await p.waitForURL(/\/doc\//); await p.locator('.svc-card').first().waitFor(); await p.waitForTimeout(900); return idOf(p); };
const write = (p, id, more) => p.evaluate(async ([id, more]) => { const { adminDb: db } = await import('/test/mock/quiz-admin.ts'), f = await db.doc(`sharedDocs/${id}`).get(); await db.doc(`sharedDocs/${id}`).update({ ...more, ...(more.survey ? { survey: { ...f.get('survey'), ...more.survey } } : {}) }); }, [id, more]);
const many = (n) => [{ id: 's1', title: '', text: '', questions: Array.from({ length: n }, (_, i) => ({ id: `q${i}`, type: 'single', prompt: `Question ${i + 1}: how was this part of the course for you?`, options: ['Good', 'Fine', 'Not good'] })) }];

/** More questions than the list on the left can show: the page stays still, and the wheel works wherever the mouse is. */
async function longOne({ p, errors }, BASE) {
  const id = await blank(p, BASE); await write(p, id, { survey: { sections: many(18) } }); await p.goto(`${BASE}/doc/${id}`); await p.locator('.svc-card').nth(17).waitFor(); await p.waitForTimeout(600);
  const top = () => p.locator('.sv-tabs').evaluate((e) => Math.round(e.getBoundingClientRect().top)), at = () => p.locator('.svc').evaluate((e) => Math.round(e.scrollTop)), was = await top();
  const slid = () => p.evaluate(() => { const l = []; for (let e = document.querySelector('.svc').parentElement; e; e = e.parentElement) if (e.scrollTop) l.push(`${e.className} ${e.scrollTop}`); return l.join(); });
  for (const n of [4, 12, 17, 0]) {
    await p.locator('.svo-item .svo-row').nth(n).click(); await p.waitForTimeout(900);
    assert.equal(await top(), was, `the tabs stay under the bar after question ${n + 1}: ${await slid()}`); assert.equal(await slid(), '', 'only the middle scrolls');
    await until(p, () => p.locator('.svc-card').nth(n).evaluate((e) => { const r = e.getBoundingClientRect(), b = document.querySelector('.svc').getBoundingClientRect(); return r.top >= b.top - 1 && r.top < b.bottom - 100; }), `question ${n + 1} shows`);
  }
  // Moved by its buttons, and a new one added: the same.
  await p.locator('.svo-item .svo-row').nth(9).click(); await p.waitForTimeout(700); await p.locator('.svc-card').nth(9).getByRole('button', { name: 'Move down', exact: true }).click(); await p.waitForTimeout(500); assert.equal(await slid(), ''); await pic(p, 'long-list');
  // The wheel over a card, over the cover, and back.
  const over = async (el, by) => { const b = await el.boundingBox(), m = await p.locator('.svc').boundingBox(); await p.mouse.move(b.x + b.width / 2, Math.min(m.y + m.height - 40, Math.max(m.y + 40, b.y + b.height / 2))); const from = await at(); await p.mouse.wheel(0, by); await until(p, async () => (await at() - from) * Math.sign(by) > 100, `the wheel scrolls over ${await el.evaluate((e) => e.className)}`); await p.waitForTimeout(200); };
  await p.locator('.svc').evaluate((e) => { e.scrollTop = 0; }); await over(p.locator('.svc-cover'), 400); await over(p.locator('.svc-card').first(), 400); await over(p.locator('.svc-card').nth(1), -300);
  assert.equal(errors.length, 0, errors.join('; '));
}

export const surveyEverydayJourneys = {
  'Surveys: a long one stays still while its questions are chosen, and scrolls wherever the mouse is': longOne,
};
