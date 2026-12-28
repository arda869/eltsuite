// What a computer can do, a phone can do, or says why not. Journeys of test/smoke.mjs, with real touches.
import assert from 'node:assert/strict';
import { phone, pic, wide } from './phone-files.mjs';

/** Every button of `box` is on the screen, with nothing over it. */
async function inReach(p, box, what) {
  const bad = await p.locator(box).first().evaluate((el) => [...el.querySelectorAll('button, a')].filter((b) => b.offsetWidth && !b.disabled).flatMap((b) => {
    const r = b.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return r.left < 0 || r.right > innerWidth || !b.contains(top) ? [`${b.getAttribute('aria-label') || b.textContent}: ${Math.round(r.left)} to ${Math.round(r.right)} of ${innerWidth}`] : [];
  }));
  assert.deepEqual(bad, [], what);
}

// A lesson file’s bar had its ••• past the right edge at 360 px, with a name of any length.
async function lessonBar(s, BASE) {
  const id = await s.p.evaluate(async () => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'lesson', 'Speaking about the places we have lived in', '', { standaloneLesson: true }));
  for (const [w, h] of [[360, 740], [390, 844], [740, 360]]) {
    const at = `at ${w} px`, d = await phone(s, w, h), more = d.locator('.lf-lesson-menu');
    await d.goto(`${BASE}/doc/${id}`); await more.waitFor({ timeout: 60000 }); await d.locator('.wait-cover').waitFor({ state: 'detached' });
    await inReach(d, '.suite-topbar', `the lesson’s bar ${at}`); await wide(d, `the lesson ${at}`); await pic(d, `lesson-bar-${w}`);
    await more.tap(); await d.getByRole('menuitem', { name: 'Add to a class…' }).waitFor(); await d.context().close();
  }
}

export const phoneParityJourneys = () => ({
  'Phone parity: every button of a lesson’s bar is on the screen, whatever its name': (s, BASE) => lessonBar(s, BASE),
});
