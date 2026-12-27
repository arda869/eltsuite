// A lesson's card shows its own first page, in My Files and the Lessons app. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const change = (p, how, arg) => p.evaluate(([how, arg]) => { const fs = JSON.parse(localStorage.mockfs); new Function('fs', 'arg', how)(fs, arg); localStorage.mockfs = JSON.stringify(fs); }, [how, arg]);
/** How many times pages were laid out to be drawn, and how many at once. */
const count = (p) => p.addInitScript(() => {
  window.__laid = 0; window.__most = 0;
  const frames = () => [...document.querySelectorAll('iframe[aria-hidden]')].filter((f) => f.style.width === '1200px').length;
  new MutationObserver((all) => { window.__laid += all.flatMap((m) => [...m.addedNodes]).filter((n) => n.tagName === 'IFRAME' && n.style.width === '1200px').length; window.__most = Math.max(window.__most, frames()); }).observe(document, { childList: true, subtree: true });
});
/** Nothing was drawn for a while. */
const still = (p) => p.waitForFunction(() => { if (window.__was !== window.__laid) { window.__was = window.__laid; window.__when = Date.now(); } return Date.now() - window.__when > 6000; }, null, { timeout: 180000, polling: 500 });
const laid = (p) => p.evaluate(() => window.__laid);
const cards = (p) => p.getByRole('group', { name: 'Show files as' }).getByRole('button').last().click();
const FILE = `const text = (t) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });
for (const [id, title, tasks] of arg) {
  fs['sharedDocs/' + id] = { kind: 'lesson', docKey: 'file-' + id, title, owner: 'teacher1', ownerName: 'Arda', memberIds: [], members: {}, classes: {}, path: '', mode: 'online', ltype: 'lesson', createdAt: { __ts: Date.now() - 9e6 }, updatedAt: { __ts: Date.now() - 9e6 } };
  tasks.forEach((t, i) => (fs['sharedDocs/' + id + '/tasks/t' + i] = { kind: 'task', title: '', instructions: t, content: text(t), order: i, hidden: false, locked: false }));
}`;

export const lessonCardJourneys = {
  'A lesson’s card shows its own first page: drawn once, kept, and drawn again when the lesson changes': async (s, BASE) => {
    const { p, demo } = s;
    await count(p);
    await change(p, FILE, [['f-talk', 'Weekend talk', ['Talk about your weekend.']], ['f-empty', 'Nothing yet', []]]);
    await p.goto(`${BASE}/lessons`); await cards(p);
    const tile = (name) => p.locator('.ftile-file, .af-card').filter({ hasText: name }).first(), pic = (name) => tile(name).locator('.fh-prev.page img');
    // Until it is ready the card keeps its sketch, and nothing moves when the page comes.
    await tile('Weekend talk').waitFor(); const size = async () => { const b = await tile('Weekend talk').boundingBox(); return [Math.round(b.width), Math.round(b.height)]; };
    assert.equal(await tile('Weekend talk').locator('.fh-prev').count(), 1); const was = await size();
    await pic('Weekend talk').waitFor({ timeout: 60000 });
    assert.deepEqual(await size(), was, 'the card changed size');
    const lesson = await p.evaluate(({ classId, itemId }) => JSON.parse(localStorage.mockfs)[`classes/${classId}/items/${itemId}`].title, demo);
    await pic(lesson).waitFor({ timeout: 60000 });
    await still(p);
    assert.equal(await tile('Nothing yet').locator('.fh-prev.lesson').count(), 1, 'a lesson with nothing to print keeps its sketch');
    assert.equal(await p.evaluate(() => window.__most), 1, 'more than one page was drawn at a time');
    const first = await pic('Weekend talk').getAttribute('src');

    // Again, and in My Files: kept, not drawn.
    await p.reload(); await pic('Weekend talk').waitFor(); await pic(lesson).waitFor(); await p.waitForTimeout(1200); assert.equal(await laid(p), 0, 'drawn again');
    await p.goto(`${BASE}/my-files`); await pic('Weekend talk').waitFor(); assert.equal(await pic('Weekend talk').getAttribute('src'), first); assert.equal(await tile('Weekend talk').locator('.fh-prev').evaluate((e) => e.offsetHeight), 150);
    await p.waitForTimeout(1200); assert.equal(await laid(p), 0, 'My Files drew what Lessons had');

    // Opened, and nothing changed: looked at, not drawn. Changed: drawn again, with the old page there until then.
    await p.goto(`${BASE}/doc/f-talk`); await p.getByText('Talk about your weekend.').first().waitFor(); await p.waitForTimeout(500);
    await p.goto(`${BASE}/lessons`); await pic('Weekend talk').waitFor(); await p.waitForTimeout(2500); assert.equal(await laid(p), 0, 'opened but not changed');
    await p.goto(`${BASE}/doc/f-talk`); await p.getByText('Talk about your weekend.').first().waitFor(); await p.waitForTimeout(500);
    await change(p, "fs['sharedDocs/f-talk/tasks/t0'].instructions = 'Talk about a film you like, and why.';");
    await p.goto(`${BASE}/lessons`);
    await p.waitForFunction((old) => { const i = [...document.querySelectorAll('.ftile-file, .af-card')].find((x) => x.innerText.includes('Weekend talk'))?.querySelector('.fh-prev.page img'); return i && i.src !== old; }, first, { timeout: 60000 });
    assert.equal(await laid(p), 1, 'only the lesson that changed is drawn');
    // Not in a class's list.
    await p.goto(`${BASE}/class/${demo.classId}`); await p.getByText(lesson).first().waitFor(); assert.equal(await p.locator('.fh-prev').count(), 0);
  },
  'Two hundred lessons: only the pages on the screen are drawn, one at a time': async (s, BASE) => {
    const { p } = s;
    await count(p);
    await change(p, FILE, Array.from({ length: 200 }, (_, i) => ['m' + i, `Lesson number ${i}`, [`Talk about number ${i}.`]]));
    await p.goto(`${BASE}/lessons`); await cards(p);
    await p.locator('.fh-prev.page img').first().waitFor({ timeout: 60000 });
    // The page answers while they are drawn.
    await p.keyboard.press('Control+k'); await p.getByRole('dialog').waitFor({ timeout: 5000 }); await p.keyboard.press('Escape');
    await still(p);
    const drawn = await laid(p), near = await p.evaluate(() => [...document.querySelectorAll('.fh-lesson')].filter((e) => { const b = e.getBoundingClientRect(); return b.top < innerHeight + 110 && b.bottom > -110; }).length);
    assert.ok(drawn > 0 && drawn <= near, `${drawn} drawn, ${near} on the screen`);
    assert.equal(await p.evaluate(() => window.__most), 1);
  },
};
