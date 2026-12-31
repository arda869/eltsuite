// A new teacher's first Home, and the pictures on the Resource Hub's cards. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const edit = (p, how, arg) => p.evaluate(([how, arg]) => { const fs = JSON.parse(localStorage.mockfs); new Function('fs', 'arg', how)(fs, arg); localStorage.mockfs = JSON.stringify(fs); }, [how, arg]);
/** Which parts of the first Home were ever on the page since it opened, even for a moment. */
const watch = (p) => p.addInitScript(() => { window.__first = []; new MutationObserver(() => { for (const q of ['.is-first', '.hm-look', '.hm-hub']) if (document.querySelector(q) && !window.__first.includes(q)) window.__first.push(q); }).observe(document, { childList: true, subtree: true, attributes: true }); });
const NO_CLASSES = "for (const k in fs) if (k.startsWith('classes/')) delete fs[k]; for (const k in fs) if (/^(personalDocs|sharedDocs)\\//.test(k)) delete fs[k];";

export const firstHomeJourneys = {
  'A new teacher’s first Home: make a class, the demo class and three activities, and it goes with the first class': async (s, BASE) => {
    const { p } = s;
    await p.evaluate(async () => (await import('/test/hub-pages-seed.ts')).seedPreparedHub());
    const kept = await p.evaluate(() => localStorage.mockfs);
    await watch(p);
    // Someone who has taught a lesson of their own never sees it, not for a moment. (Until then, “Ready to teach” stays: first-lesson.mjs.)
    await edit(p, "const k = Object.keys(fs).find((x) => /^classes\\/[^/]+$/.test(x) && fs[x].teacherId === 'teacher1'); fs[k] = { ...fs[k], name: 'B1 Evening', demo: false }; fs[k + '/items/taught'] = { type: 'lesson', title: 'Last week', order: 0, schedule: { at: Date.now() - 7 * 864e5 } };");
    await p.goto(`${BASE}/`); await p.locator('.hm-cards').waitFor(); await p.locator('.gs-line').waitFor(); await p.waitForTimeout(800);
    assert.deepEqual(await p.evaluate(() => window.__first), [], 'a teacher with classes saw the first Home');
    // Nor someone whose only class is a colleague's, shared with them.
    await edit(p, "for (const k in fs) if (/^classes\\/[^/]+$/.test(k) && fs[k].teacherId === 'teacher1') fs[k] = { ...fs[k], teacherId: 'someone-else', teacherIds: ['teacher1'] };");
    await p.goto(`${BASE}/`); await p.locator('.hm-cards').waitFor(); await p.waitForTimeout(800);
    assert.deepEqual(await p.evaluate(() => window.__first), [], 'a teacher with a shared class saw the first Home');

    // No class at all.
    await p.evaluate((was) => { localStorage.mockfs = was; }, kept);
    await edit(p, NO_CLASSES);
    await p.goto(`${BASE}/`);
    await p.getByRole('heading', { name: 'Make your first class' }).waitFor();
    await p.getByRole('heading', { name: 'Or look round first' }).waitFor();
    await p.getByRole('heading', { name: 'Ready to teach' }).waitFor();
    assert.equal(await p.locator('.gs-line').count(), 0, '“New here?” says the first step again');
    const cards = p.locator('.hm-hub a');
    assert.equal(await cards.count(), 3);
    await p.waitForFunction(() => document.querySelectorAll('.hm-hub img').length === 3, null, { timeout: 90000 });
    // A phone: nothing wider than the screen, and room under the demo button.
    await p.setViewportSize({ width: 390, height: 844 });
    const phone = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth, room: document.querySelector('.hm-look').getBoundingClientRect().bottom - document.querySelector('.hm-look .btn').getBoundingClientRect().bottom }));
    assert.ok(phone.wide <= 390 && phone.room >= 16, JSON.stringify(phone));
    await p.setViewportSize({ width: 1300, height: 900 });
    // An activity opens in the Hub.
    const title = await cards.first().locator('b').innerText();
    await cards.first().click(); await p.waitForURL(/\/resource-hub\?activity=/); await p.getByRole('dialog').getByRole('heading', { name: title }).first().waitFor();

    // With no connection to the Hub, or nothing published, the rest is still there.
    await p.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'query', path: 'resourceHub', count: 9, code: 'unavailable' }])));
    await p.goto(`${BASE}/`); await p.getByRole('button', { name: 'Try a demo class' }).waitFor(); await p.waitForTimeout(800);
    assert.equal(await p.locator('.hm-hub').count(), 0);
    await p.evaluate(() => sessionStorage.removeItem('mockfs-faults'));
    await edit(p, "for (const k in fs) if (k.startsWith('resourceHub')) delete fs[k];");
    await p.goto(`${BASE}/`); await p.getByRole('button', { name: 'Try a demo class' }).waitFor(); await p.waitForTimeout(800);
    assert.equal(await p.locator('.hm-hub').count(), 0);

    // The demo class opens, and Home is their own from then on.
    await p.getByRole('button', { name: 'Try a demo class' }).click();
    await p.waitForURL(/\/class\/[^/]+$/, { timeout: 60000 });
    await p.goto(`${BASE}/`); await p.locator('.hm-cards', { hasText: 'Demo class' }).waitFor(); await p.locator('.gs-line').waitFor(); await p.waitForTimeout(500);
    assert.deepEqual(await p.evaluate(() => window.__first), [], 'the first Home came back');
  },

  'Resource Hub cards show the activity from its first picture or board, and nothing moves while pictures arrive': async (s, BASE) => {
    const { p } = s;
    await p.evaluate(async () => (await import('/test/hub-pages-seed.ts')).seedPreparedHub());
    await p.goto(`${BASE}/resource-hub`);
    const card = (title) => p.locator('.hb-card', { hasText: title }).last();
    await card('Have you ever? Snakes and ladders').waitFor();
    const heights = () => p.locator('.hb-card').evaluateAll((all) => all.map((x) => x.offsetHeight).join());
    const before = await heights();
    const begins = async (title) => {
      await card(title).scrollIntoViewIfNeeded(); await card(title).locator('.hb-pic img').waitFor({ timeout: 90000 });
      // How far down its page the picture starts, and that the page fills the card's width.
      return card(title).locator('.hb-pic').evaluate((pic) => { const box = pic.getBoundingClientRect(), page = pic.querySelector('.front').getBoundingClientRect(); return { start: (box.top - page.top) / page.height, full: page.left <= box.left && page.right >= box.right && page.bottom >= box.bottom }; });
    };
    // The header band ends a tenth of the way down. The board of Snakes and ladders is under the words before it, and above the table after it.
    for (const [title, from, to] of [['What would you do?', .1, .14], ['When can we meet?', .15, .19], ['Have you ever? Snakes and ladders', .29, .34]]) {
      const { start, full } = await begins(title);
      if (process.env.HUB_CARD_PICS) await card(title).screenshot({ path: `${process.env.HUB_CARD_PICS}/${title.replace(/\W+/g, '-')}.png` });
      assert.ok(start >= from && start <= to && full, `${title} starts at ${start}`);
    }
    assert.equal(await heights(), before, 'cards changed size as their pictures came');
    // The bookmark is beside the time, off the page, and saves without opening the activity.
    const one = card('When can we meet?'), mark = one.locator('.hb-save-mark');
    const [a, b, c] = [await mark.boundingBox(), await one.locator('.hb-meta').boundingBox(), await one.locator('.hb-card-art').boundingBox()];
    assert.ok(Math.abs(a.y + a.height / 2 - b.y - b.height / 2) < 4 && a.y > c.y + c.height, 'the bookmark is not beside the time');
    await mark.click(); await one.locator('.hb-save-mark.saved').waitFor();
    assert.equal(await p.getByRole('dialog').count(), 0);
  },
};
