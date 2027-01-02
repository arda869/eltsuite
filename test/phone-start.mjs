// The start pages on a phone: files first and + Make, a row swiped for Share and Delete, several files chosen, My Files
// sideways, and the Resource Hub. Journeys of test/smoke.mjs, with real touches.
import assert from 'node:assert/strict';
import { drag, fingers, phone, pic, until, wide } from './phone-files.mjs';

const SIZES = [[390, 844], [360, 740, 'dark'], [844, 390]].filter(([w]) => !process.env.PHONE_W || w === Number(process.env.PHONE_W));

async function starts(s, BASE, axe) {
  await s.p.evaluate(async () => { const m = await import('/src/lib/sharedDocs.ts'); for (const t of ['Speaking club plan', 'Term plan', 'Book list']) await m.newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc', t); });
  for (const [w, h, scheme] of SIZES) {
    const at = `at ${w} px`, d = await phone(s, w, h, scheme), make = d.getByRole('button', { name: 'Make', exact: true }), row = (t) => d.locator('.af-row', { hasText: t });
    await d.goto(`${BASE}/collab`); await make.waitFor({ timeout: 90000 }); await row('Term plan').waitFor();
    // The files, and nothing between them and the top but where to look.
    assert.equal(await d.locator('.mk-make, .af-view').count(), 0, `templates stand before the files ${at}`); await fingers(d, '.af-tabs button.on', `the tab ${at}`, true); await fingers(d, '.af-row', `a row ${at}`); await wide(d, at); await axe(d, `Collab's start page ${at}`); await pic(d, `collab-start-${w}`);
    // + Make: blank first, two templates, then all of them. Back closes each.
    await make.tap(); const sheet = d.getByRole('dialog', { name: 'Make a document' }); await sheet.waitFor(); assert.equal(await sheet.locator('.mk-card').count(), 2); await d.waitForTimeout(400); await axe(d, `Make a document ${at}`); await pic(d, `make-${w}`);
    await sheet.getByRole('button', { name: 'All templates' }).tap(); const all = d.getByRole('dialog', { name: 'More templates' }); await all.waitFor(); await sheet.waitFor({ state: 'detached' }); await d.waitForTimeout(500); assert.ok(await all.isVisible(), `the templates closed with the sheet ${at}`);
    await d.goBack(); await all.waitFor({ state: 'detached' }); assert.match(d.url(), /\/collab$/);
    // A finger to the left shows Share and Delete; a touch elsewhere puts the row back and opens nothing.
    const swipe = async (t) => { await row(t).evaluate((x) => x.scrollIntoView({ block: 'center' })); const b = await row(t).boundingBox(); await drag(d, [w - 70, w - 250], b.y + b.height / 2, b.y + b.height / 2); await d.waitForTimeout(250); };
    await swipe('Term plan'); const act = (n) => d.locator('.row-swipe').getByRole('button', { name: n }); await act('Delete').waitFor(); await fingers(d, '.row-swipe', `Share and Delete ${at}`); await pic(d, `swipe-${w}`);
    // The finger goes where the row is: moving the page to it first would put the open row back by itself.
    // Measured until the list is still: it may be in the middle of a movement.
    // Files made in the same moment stand in any order, so the row beside it is asked for, not named.
    const names = await d.locator('.af-row').allInnerTexts(), i = names.findIndex((t) => t.includes('Term plan')), beside = d.locator('.af-row').nth(i > 0 ? i - 1 : i + 1);
    let spot, there; for (let n = 0; n < 20; n++) { const next = await beside.locator('.af-open').boundingBox(); spot = [next.x + 24, next.y + next.height / 2]; there = await d.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e?.closest('.af-row') ? '' : `${e?.className || e?.tagName || 'nothing'} at ${Math.round(y)} of ${innerHeight}`; }, spot); if (!there) break; await d.waitForTimeout(150); }
    assert.equal(there, '', `the row beside the open one is out of reach ${at}`);
    await d.touchscreen.tap(...spot); await act('Delete').waitFor({ state: 'detached' }); await d.waitForTimeout(300); assert.match(d.url(), /\/collab$/, `closing the row opened a file ${at}`);
    await swipe('Term plan'); await act('Share').tap(); await d.locator('.wn').first().waitFor(); await d.goBack(); await d.locator('.wn').first().waitFor({ state: 'detached' });
    await swipe('Term plan'); await act('Delete').tap(); await row('Term plan').waitFor({ state: 'detached' }); await d.getByRole('button', { name: 'Undo' }).tap(); await row('Term plan').waitFor();
    // Hold one, tap another: what to do is at the foot, each with its name. Back clears.
    // Holding opens the file's menu, as in every list; “Choose several” is in it.
    // The row has just come back with Undo: it is held where it stands once the list is still, in the middle of the screen.
    const stands = async () => { await row('Term plan').evaluate((x) => x.scrollIntoView({ block: 'center' })); return row('Term plan').boundingBox(); };
    let b = await stands(); for (let n = 0, still = 0; n < 40 && still < 3; n++) { await d.waitForTimeout(100); const next = await stands(); still = Math.abs(next.y - b.y) < 1 ? still + 1 : 0; b = next; }
    await hold(d, 140, b.y + b.height / 2); const several = d.getByRole('menuitem', { name: 'Choose several' }); await several.waitFor(); assert.match(d.url(), /\/collab$/, `holding opens the file ${at}`); await axe(d, `A file held ${at}`); await pic(d, `held-${w}`); await several.tap(); const bar = d.locator('.pho-picks'); await bar.waitFor(); await row('Book list').locator('.af-open').tap(); await bar.getByText('2 selected').waitFor();
    assert.deepEqual(await bar.locator('.pho-picks-acts button').allInnerTexts(), ['Star', 'Delete']); await fingers(d, '.pho-picks', `the bar ${at}`); assert.equal(await make.isVisible(), false); await axe(d, `Files chosen ${at}`); await pic(d, `chosen-${w}`);
    await d.goBack(); await bar.waitFor({ state: 'detached' }); assert.match(d.url(), /\/collab$/);
    // The star is in the menu, and marks the row.
    await row('Book list').getByRole('button', { name: 'More for Book list' }).tap(); await d.getByRole('menuitem', { name: /^(Star|Remove star)$/ }).tap(); await until(d, `no star ${at}`, () => row('Book list').getByRole('img', { name: 'Starred' }).count()); await row('Book list').getByRole('button', { name: 'More for Book list' }).tap(); await d.getByRole('menuitem', { name: 'Remove star' }).tap();
    // A blank document opens, ready to be written in; Back comes to the list.
    await make.tap(); await sheet.getByRole('button', { name: /^Blank document/ }).tap(); await d.waitForURL(/\/doc\//); await d.locator('.wbar').waitFor();
    // My Files: the places in one line, then the files, either way up.
    await d.goto(`${BASE}/my-files?show=files`); const first = d.locator('.ma-lrow').first(); await first.waitFor({ timeout: 60000 }); const top = (await first.boundingBox()).y; assert.ok(top < (h > 500 ? 330 : 300), `the files begin at ${top} px ${at}`); await wide(d, `My Files ${at}`); await axe(d, `My Files ${at}`); await pic(d, `my-files-${w}`); await d.context().close();
  }
  // A computer has its row of templates, its stars and no phone parts.
  await s.p.goto(`${BASE}/collab`); await s.p.locator('.mk-make').waitFor(); await s.p.locator('.af-star').first().waitFor(); assert.equal(await s.p.locator('.pho-main, .row-swipe').count(), 0);
}
async function hold(p, x, y) { await p.locator('.wait-cover').waitFor({ state: 'detached' }); const cdp = await p.context().newCDPSession(p); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await p.waitForTimeout(650); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }

async function hub(s, BASE, axe) {
  await s.p.evaluate(() => {
    const fs = JSON.parse(localStorage.getItem('mockfs')), one = (n, title, level) => { fs[`resourceHubPublished/phone${n}`] = { id: `phone${n}`, resourceType: 'lesson', collectionId: 'upr', number: `${n}`, title, summary: 'Every learner asks, answers and reports back.', focus: 'Present simple', level, minutes: 25, interaction: 'Pairs', prep: 'None', energy: 2, mode: 'Face-to-face and online', publishedAt: Date.now() - n, edition: 1, sections: [] }; };
    one(1, 'Class habits survey', 'B1'); one(2, 'Weekend stories', 'A2–B1'); one(3, 'At the hotel desk', 'B1');
    fs['resourceHubSettings/pick'] = { activityId: 'lesson-phone1', at: Date.now() }; localStorage.setItem('mockfs', JSON.stringify(fs));
  });
  for (const [w, h, scheme] of SIZES) {
    const at = `at ${w} px`, d = await phone(s, w, h, scheme), nav = d.getByRole('navigation', { name: 'Resource Hub' });
    await d.goto(`${BASE}/resource-hub`); await d.locator('.hb-card').first().waitFor({ timeout: 90000 }); await fingers(d, '.hb-tools', `search and Filters ${at}`); await fingers(d, '.hb-phone [role=group]', `the levels ${at}`); await wide(d, at); await d.waitForTimeout(600); await axe(d, `The Hub ${at}`); await pic(d, `hub-${w}`);
    // The pick of the week: its two buttons, and the rest in •••.
    const pick = d.locator('.hb-pick.is-phone'); await pick.scrollIntoViewIfNeeded(); await fingers(d, '.hb-pick .hb-actions', `the pick's buttons ${at}`); await pick.getByRole('button', { name: /^More for/ }).tap(); await d.getByRole('menuitem', { name: 'Save', exact: true }).tap(); await nav.getByRole('button', { name: 'Saved 1' }).or(nav.getByRole('button', { name: 'Saved1' })).waitFor();
    // A level and back; Saved, and Start; the collections in a sheet that Back closes.
    const b1 = nav.getByRole('button', { name: 'B1', exact: true }); await b1.tap(); await d.waitForURL(/level=B1/); assert.equal(await b1.getAttribute('aria-pressed'), 'true'); await b1.tap(); await until(d, `the level stays ${at}`, async () => !/level=/.test(d.url()));
    await nav.getByRole('button', { name: /^Saved/ }).tap(); await d.getByRole('heading', { name: 'Saved', exact: true }).waitFor(); await nav.getByRole('button', { name: 'Start', exact: true }).tap(); await until(d, `not at the start ${at}`, async () => !/saved=/.test(d.url()));
    await nav.getByRole('button', { name: 'Collections' }).tap(); const list = d.getByRole('dialog', { name: 'Collections' }); await list.waitFor(); await axe(d, `The collections ${at}`); await d.goBack(); await list.waitFor({ state: 'detached' }); assert.match(d.url(), /resource-hub/);
    await nav.getByRole('button', { name: 'Collections' }).tap(); await list.locator('.pho-row').first().tap(); await d.waitForURL(/collection=/); await list.waitFor({ state: 'detached' }); await d.waitForTimeout(500); assert.match(d.url(), /collection=/, `choosing a collection went back ${at}`);
    await d.getByRole('button', { name: 'Filters', exact: true }).tap(); await d.getByRole('dialog', { name: 'Filters' }).waitFor(); await d.goBack(); await d.getByRole('dialog', { name: 'Filters' }).waitFor({ state: 'detached' }); await d.context().close();
  }
  await s.p.goto(`${BASE}/resource-hub`); await s.p.locator('.hb-side').waitFor(); assert.equal(await s.p.locator('.hb-phone').count(), 0);
}

export const phoneStartJourneys = (axe) => ({
  'Start pages on a phone: the files first, + Make, a row swiped for Share and Delete, and several files chosen': (s, BASE) => starts(s, BASE, axe),
  'The Resource Hub on a phone: levels, the class, places and collections above the activities': (s, BASE) => hub(s, BASE, axe),
});
