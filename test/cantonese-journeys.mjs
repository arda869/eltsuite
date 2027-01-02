// The owner's Cantonese app, on a computer and on a phone: phrases are added and heard, said and compared, practised, and the
// figures and the log follow. Nobody else can find it. Journeys of test/smoke.mjs, with a made-up voice and speaker
// (test/mock/cantonese.ts). What a practice is made of is in test/cantonese/plan.test.mjs, the tones in melody.test.mjs,
// who may read it in rules.mjs. SMOKE_SHOT=<folder/> keeps pictures.
import { SECOND } from '../functions/cantonese/owner.js';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';

const kept = (p, kind) => p.evaluate((kind) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith('cantonese/') && k.split('/')[2] === kind).map(([k, v]) => ({ id: k.split('/').pop(), ...v })), kind);
const until = async (p, what, f, ms = 15000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(100)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const press = (p, name, exact = true) => p.getByRole('button', { name, exact }).first().click();
/** Nothing is wider than the screen, and what is pressed is big enough for a finger. */
const fits = async (p, what, phone) => {
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, `${what} is wider than the screen`);
  if (!phone) return;
  const small = await p.evaluate(() => [...document.querySelectorAll('.cy-list button, .cy-page button, .cy-run button')].filter((b) => b.checkVisibility()).flatMap((b) => { const r = b.getBoundingClientRect(), a = getComputedStyle(b, '::after'), more = a.content !== 'none' && a.position === 'absolute' ? -2 * (parseFloat(a.top) || 0) : 0; return r.height && r.height + Math.max(0, more) < 43.5 ? [`${b.getAttribute('aria-label') || b.innerText}: ${r.height}`] : []; }));
  assert.deepEqual(small, [], `${what}: too small for a finger`);
};
/** The bar with what is pressed never lies over the end of the page, however far down that is. */
const clearOfBar = async (p, what, last) => {
  await p.evaluate(() => { for (const el of [document.querySelector('.cy-scroll'), document.querySelector('.page-frame')]) el?.scrollTo(0, 99999); }); await p.waitForTimeout(150);
  const end = await p.locator(last).last().boundingBox(), bar = await p.locator('.cy-bar').boundingBox(); assert.ok(!bar || end.y + end.height <= bar.y + 1, `${what}: ${JSON.stringify([end, bar])}`);
  await p.evaluate(() => { for (const el of [document.querySelector('.cy-scroll'), document.querySelector('.page-frame')]) el?.scrollTo(0, 0); });
};
const pic = async (p, name) => { if (process.env.SMOKE_SHOT) writeFileSync(`${process.env.SMOKE_SHOT}${name}.png`, await p.screenshot()); };
const open = async (s, BASE, phone, weeks = false) => {
  const { p } = s;
  await p.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await p.goto(`${BASE}/dev.html?cantonese`); await p.waitForURL('**/cantonese'); await p.locator('.cy-list').waitFor();
  if (!weeks) { await p.evaluate(() => { const fs = JSON.parse(localStorage.mockfs); for (const k of Object.keys(fs)) if (k.startsWith('cantonese/')) delete fs[k]; localStorage.mockfs = JSON.stringify(fs); localStorage.removeItem('cantoneseMic'); }); await p.goto(`${BASE}/cantonese`); await p.getByText('No phrases yet').waitFor(); }
  return p;
};

/** From nothing: two phrases are added, heard from the list, one is said with two things wrong, corrected by hand, tagged and deleted. */
async function phrases(s, BASE, axe, phone) {
  const p = await open(s, BASE, phone), at = phone ? 'phone' : 'computer', box = p.getByLabel('New phrases');
  await box.fill('I’d like an iced lemon tea\n聽日見'); await press(p, 'Add 2 phrases');
  const tea = p.locator('.cy-line', { hasText: 'iced lemon tea' }), bye = p.locator('.cy-line', { hasText: 'See you tomorrow' });
  await tea.getByText('ngo5 soeng2 jiu3 bui1 dung3 ning2 caa4').waitFor(); await bye.getByText('ting1 jat6 gin3').waitFor();
  await box.fill('聽日見'); await press(p, 'Add'); await p.getByText('You have this already.').waitFor();
  // By its meaning too, and it opens from there.
  await box.fill('see you tomorrow'); await press(p, 'Add'); await press(p, 'Open ting1 jat6 gin3'); await p.getByRole('heading', { name: 'See you tomorrow' }).waitFor(); await p.goBack(); await p.locator('.cy-list').waitFor(); assert.equal((await kept(p, 'phrases')).length, 2);
  // Listening from the list: the row isn't opened, one sound at a time.
  await bye.getByRole('button', { name: /^Play/ }).click(); await bye.getByRole('button', { name: /^(Stop|Pause)/ }).waitFor();
  await tea.getByRole('button', { name: /^Play/ }).click(); await tea.getByRole('button', { name: /^(Stop|Pause)/ }).waitFor(); await bye.getByRole('button', { name: /^Play/ }).waitFor();
  assert.ok(!new URL(p.url()).searchParams.get('p')); await pic(p, `cantonese-list-${at}`); await fits(p, 'The list', phone); await axe(p, `cantonese list, ${at}`);
  await tea.locator('.cy-item').click(); await p.getByRole('heading', { name: 'I’d like an iced lemon tea' }).waitFor();
  const page = p.locator('.cy-page'); await page.getByRole('button', { name: 'Listen', exact: true }).and(p.locator(':enabled')).waitFor();
  // Looked at for two seconds: that is a line in the log. A glance isn't.
  await p.waitForTimeout(2600);
  // bui1 is said too low, and caa4 without its fall; the rest is right. The sounds are all right.
  const secs = await p.evaluate(() => window.__cantoneseSays({ jyutping: 'ngo5 soeng2 jiu3 bui1 dung3 ning2 caa4', text: '我想要杯凍檸茶', how: { tones: [undefined, undefined, undefined, 3, undefined, undefined, 2] } }));
  const mic = page.getByRole('button', { name: 'Say it', exact: true }), stop = page.getByRole('button', { name: 'Stop', exact: true }), was = await mic.boundingBox(); await mic.click(); await stop.waitFor(); const now = await stop.boundingBox();
  assert.ok(['x', 'y', 'width', 'height'].every((k) => Math.abs(was[k] - now[k]) < 1.5), `Stop is where Say it was: ${JSON.stringify([was, now])}`);
  // A syllable pressed meanwhile plays nothing into the recording.
  await p.locator('.cy-pic button').first().click({ force: true, noWaitAfter: true }).catch(() => {}); await p.waitForTimeout(secs * 1000 + 900); await stop.click();
  const line = page.locator('.cy-sum'); await line.getByText('The sounds are clear.').waitFor({ timeout: 20000 });
  // One thing at a time, and the words beside the syllable say the same as the line above.
  assert.match((await line.innerText()).replace(/\s+/g, ' '), /^The sounds are clear\. Now the tone of caa4 ?\. Start lower, then let it fall\.$/);
  const signs = (await page.locator('.cy-sign.is-off').allInnerTexts()).map((x) => x.trim()); assert.deepEqual(signs, ['Go higher', 'Start lower']);
  assert.match(await page.getByRole('button', { name: 'Say it again' }).getAttribute('class'), /is-main/);
  if (phone) assert.ok((await line.boundingBox()).y < 300, 'the result is seen without scrolling');
  await pic(p, `cantonese-said-${at}`); await fits(p, 'A phrase', phone); await axe(p, `cantonese said, ${at}`);
  await line.getByRole('button', { name: 'Hear caa4 again, then your own' }).click(); await line.getByText('Yours ', { exact: false }).waitFor();
  // In real timing the same signs stand under the same syllables, and it fits.
  await press(p, 'Real timing'); await p.locator('.cy-timing').waitFor(); assert.equal(await p.locator('.cy-tcell').count(), 14); assert.equal(await p.locator('.cy-tsign .is-clear').count(), 5); await fits(p, 'Real timing', phone); await press(p, 'Lined up'); await p.locator('.cy-pic').waitFor();
  await clearOfBar(p, 'A phrase', '.cy-foot');
  await until(p, 'the try is kept', async () => { const [x] = (await kept(p, 'phrases')).filter((x) => x.jyutping.startsWith('ngo5')); return x.tries?.[0]?.tones.map((t) => t.syllable).join() === 'bui1,caa4' || x; });
  await until(p, 'the recording is kept', async () => (await kept(p, 'takes')).length > 0 || 'none');
  // A correction by hand stays, and the phrase has a tag.
  await press(p, 'Edit'); await p.getByLabel('English').fill('An iced lemon tea for me');
  // An unusual reading is asked about once.
  const jyut = page.locator('.cy-edit input').nth(1); await jyut.fill('ngo5 soeng2 jiu3 bui1 dung3 ning2 caak6'); await press(p, 'Save'); await p.getByText('is an unusual way to read', { exact: false }).waitFor(); await fits(p, 'The warning', phone); await jyut.fill('ngo5 soeng2 jiu3 bui1 dung3 ning2 caa4'); await press(p, 'Save'); await p.getByRole('heading', { name: 'An iced lemon tea for me' }).waitFor();
  await page.getByRole('button', { name: 'Add a tag' }).click(); await page.getByRole('textbox').fill('food'); await p.keyboard.press('Enter');
  await until(p, 'hand and tag', async () => { const [x] = (await kept(p, 'phrases')).filter((x) => x.jyutping.startsWith('ngo5')); return (x.own.english === 'hand' && x.tags.join() === 'food') || x; });
  // A note of one's own, with Cantonese in it to hear.
  await press(p, 'Add a note of your own'); await p.getByLabel('My note').fill('Said after 多謝 (do1 ze6) at the café'); await press(p, 'Save'); await press(p, 'Play do1 ze6'); await until(p, 'the words in the note are said', async () => (await kept(p, 'sounds')).some((x) => x.text === '多謝') || 'no sound'); await pic(p, `cantonese-note-${at}`); await fits(p, 'A note', phone);
  // One that is added while another tag is chosen says where it went, and takes the tag if it is wanted.
  if (phone) await p.goBack(); await p.locator('.cy-tag', { hasText: 'food' }).first().click(); await box.fill('Good morning'); await press(p, 'Add'); await p.getByText('Added. It isn’t in this list', { exact: false }).waitFor(); await press(p, 'Add the tag “food”'); await p.locator('.cy-line', { hasText: 'zou2 san4' }).waitFor();
  // Selecting: every row of the panel is above the edge of the screen and of the app's own bar.
  await press(p, 'Select'); await p.locator('.cy-item', { hasText: 'zou2 san4' }).click(); const low = Math.max(...await p.locator('.cy-together button').evaluateAll((all) => all.map((b) => b.getBoundingClientRect().bottom))), edge = await p.evaluate(() => { const r = document.querySelector('.pho-bar')?.getBoundingClientRect(); return r?.height ? r.top : innerHeight; }); assert.ok(low <= edge, `the panel is seen: ${low}, ${edge}`); await pic(p, `cantonese-select-${at}`);
  await p.locator('.cy-together').getByRole('button', { name: /^Delete/ }).click(); await press(p, 'Delete phrase'); await p.locator('.cy-line', { hasText: 'zou2 san4' }).waitFor({ state: 'detached' }); if (await p.locator('.cy-together').count()) await press(p, 'Done'); await p.locator('.cy-line', { hasText: 'iced lemon tea' }).locator('.cy-item').click(); await p.getByRole('heading', { name: 'An iced lemon tea for me' }).waitFor();
  // Deleting takes the sound and the recordings along.
  await press(p, 'Delete'); await p.getByText('Its sound and your recordings of it go too.', { exact: false }).waitFor(); await press(p, 'Delete phrase');
  await until(p, 'all of it is gone', async () => { const a = await kept(p, 'phrases'), b = await kept(p, 'takes'), c = await kept(p, 'sounds'); return (a.length === 1 && !b.length && c.every((x) => x.phrase === a[0].id)) || [a.length, b.length, c.length]; });
  // What was done is written down, with what was hard.
  await until(p, 'the log', async () => { const all = await kept(p, 'events'), did = all.map((e) => e.did), said = all.find((e) => e.did === 'said'); return (did.includes('opened') && all.some((e) => e.did === 'listened' && e.from === 'list') && said?.result === 'some parts unclear' && said.hard.map((h) => h.syllable).join() === 'bui1,caa4') || all.map((e) => [e.did, e.result]); });
}

/** Three weeks in: a practice from start to end, and the Progress page counts it. */
async function practice(s, BASE, axe, phone) {
  const p = await open(s, BASE, phone, true), at = phone ? 'phone' : 'computer', before = (await kept(p, 'events')).length, waiting = Number((await p.locator('.cy-practise').innerText()).match(/^(\d+) to practise/)?.[1]);
  assert.ok(waiting > 0); await press(p, 'Practise'); await p.locator('.cy-run').waitFor(); await axe(p, `cantonese practice, ${at}`);
  // An old record held saying and hearing together. Hearing goes on from it, and saying is never higher.
  const study = Object.fromEntries((await kept(p, 'study')).map((x) => [x.id, x])), ids = Object.keys(study.speak.cards); assert.ok(study.say.from && ids.length > 5); for (const id of ids) { assert.equal(study.hear.cards[id].box, study.speak.cards[id].box); assert.ok((study.say.cards[id]?.box ?? 0) <= study.speak.cards[id].box, id); }
  const count = async () => Number((await p.locator('.cy-count').innerText()).match(/^(\d+) of (\d+)/)[1]), total = Number((await p.locator('.cy-count').innerText()).match(/of (\d+)/)[1]); let again = false;
  const seen = new Set();
  for (let i = 0; i < 70 && !(await p.locator('.cy-over').count()); i++) {
    if (await p.locator('.cy-match').count()) {
      const [l, r] = [p.locator('.cy-tiles > div').first().getByRole('button'), p.locator('.cy-tiles > div').last().getByRole('button')], n = await l.count(); let wrong = 0; seen.add('match'); await fits(p, 'Matching', phone);
      assert.equal((await l.allInnerTexts()).join(''), '', 'only sounds on the left'); assert.match(await l.first().getAttribute('aria-label'), /^Sound 1$/);
      // The pairs that are found move to the top, side by side.
      for (let a = 0; a < n; a++) for (let c = a; c < n; c++) { await l.nth(a).click(); await r.nth(c).click(); await p.waitForTimeout(80); if (/What you heard means “.+”, not “.+”\./.test(await p.locator('.cy-matchsays').innerText())) wrong++; else break; }
      assert.ok(wrong > 0, 'none stood side by side at the start'); await p.getByText(/^[0-4] of 5 at the first try\.$/).waitFor(); await pic(p, `cantonese-match-${at}`);
      await press(p, 'Next');
    } else if (await p.locator('.cy-options').count()) {
      // Only the sound until it is answered, and all four answers on the screen.
      assert.equal(await p.locator('.cy-pic, .cy-time, .cy-tone').count(), 0, 'no picture gives it away');
      const low = Math.max(...await p.locator('.cy-options button').evaluateAll((all) => all.map((b) => b.getBoundingClientRect().bottom))), floor = (await p.locator('.cy-bar').boundingBox())?.y ?? p.viewportSize().height; assert.equal(await p.locator('.cy-options button').count(), 4); assert.ok(low <= floor, `the answers are seen: ${low}, ${floor}`);
      seen.add('choice'); await p.locator('.cy-options button').first().click(); await p.locator('.cy-pic').waitFor(); if (!(await p.getByText('That’s the one.').count())) { seen.add('wrong'); await p.locator('.cy-mixed').getByRole('button', { name: /^Play/ }).waitFor(); } await press(p, 'Next');
    } else if (await p.getByText('A new phrase', { exact: true }).count()) { const n = await count(); seen.add('meet'); await p.locator('.cy-pic').waitFor(); await press(p, 'Next'); assert.equal(await count(), n, 'meeting one is no card of its own'); }
    else { seen.add((await p.locator('.cy-chunk').count()) ? 'read' : 'card'); await press(p, 'Show'); await p.getByRole('group', { name: 'Did you know it?' }).waitFor(); if (i < 3) { await fits(p, 'A card', phone); await clearOfBar(p, 'A card', '.cy-card'); } const n = await count(); await press(p, again ? 'Got it' : 'Again', false); await p.waitForTimeout(100); if (!again) { assert.equal(await count(), n, 'Again isn’t done'); again = true; } }
    await p.waitForTimeout(350);
  }
  await p.getByRole('heading', { name: /^(All done|Done) for now$/ }).waitFor(); assert.ok(seen.size >= 4, [...seen].join()); await p.getByText(`All ${total} done in`, { exact: false }).waitFor(); await pic(p, `cantonese-done-${at}`);
  await press(p, 'Back to your phrases'); await p.locator('.cy-list').waitFor();
  await until(p, 'nothing is waiting twice', async () => !/to practise again/.test(await p.locator('.cy-practise').innerText()) || p.locator('.cy-practise').innerText());
  await until(p, 'each card is a line, and so is the practice', async () => { const all = await kept(p, 'events'); return (all.length > before + total / 2 && all.some((e) => e.did === 'session' && !e.session.startsWith('demo'))) || [before, all.length]; });
  await press(p, 'Progress'); await p.getByRole('heading', { name: 'How well you know them' }).waitFor(); await p.getByText('Following them by ear').waitFor(); assert.equal(await p.locator('.cy-daylist li').count(), 0, 'the log is folded'); await press(p, 'Show the log'); await p.locator('.cy-daylist li').first().waitFor(); await pic(p, `cantonese-progress-${at}`); await fits(p, 'Progress', phone); await axe(p, `cantonese progress, ${at}`);
  // The made-up sheet is linked, read and unlinked.
  await press(p, 'Settings'); await p.getByText('cantonese@example.iam.gserviceaccount.com').waitFor(); await p.getByPlaceholder(/docs\.google\.com/).fill('https://docs.google.com/spreadsheets/d/made-up/edit'); await press(p, 'Open the sheet'); await press(p, 'Link this sheet');
  await until(p, 'rows come in', async () => (await kept(p, 'phrases')).some((x) => x.text === '飲茶') || 'not yet'); await pic(p, `cantonese-settings-${at}`); await fits(p, 'Settings', phone); await axe(p, `cantonese settings, ${at}`);
}

/** Another super admin and another teacher find nothing: the page is the ordinary one for a place that isn't there. */
async function nobodyElse(s, BASE) {
  const { p } = s, menu = p.getByRole('menu', { name: 'All apps' });
  /** The apps, and what searching for the name finds. */
  const places = async () => {
    await p.goto(`${BASE}/`); await p.getByRole('button', { name: 'All apps' }).first().click(); await menu.waitFor(); await p.waitForTimeout(600); const apps = await menu.innerText(); assert.match(apps, /Collab/); await p.keyboard.press('Escape');
    await menu.waitFor({ state: 'detached' }); await p.keyboard.press('Control+k'); const search = p.getByRole('dialog', { name: 'Search ELT Suite' }), box = search.locator('input').first(), options = search.getByRole('option');
    // Something everybody finds comes first, so that the search has read its list.
    await box.fill('Collab'); await options.filter({ hasText: 'Collab' }).first().waitFor(); await box.fill('Cantonese'); await p.waitForTimeout(1500); const found = await options.filter({ hasText: 'Cantonese' }).count(); await p.keyboard.press('Escape');
    return [/Cantonese/.test(apps), found > 0];
  };
  for (const boss of [false, true]) {
    if (boss) await p.evaluate(() => { const fs = JSON.parse(localStorage.mockfs); fs['superAdmins/teacher@example.com'] = { name: 'Another admin' }; localStorage.mockfs = JSON.stringify(fs); });
    const gone = p.getByText('We couldn’t find that page.'); await p.goto(`${BASE}/not-a-real-place`); await gone.waitFor(); await p.waitForTimeout(800); const nowhere = (await p.locator('body').innerText()).trim();
    await p.goto(`${BASE}/cantonese`); await gone.waitFor(); await p.waitForTimeout(800); assert.equal((await p.locator('body').innerText()).trim(), nowhere);
    assert.ok(!(await p.evaluate(() => performance.getEntriesByType('resource').some((r) => /\/src\/cantonese\/CantonesePage/.test(r.name)))), 'the app isn’t even loaded');
    assert.deepEqual(await places(), [false, false]);
  }
  // The owner finds it in both, so the check above looks in the right places.
  await p.goto(`${BASE}/dev.html?cantonese`); await p.waitForURL('**/cantonese'); await p.locator('.cy-list').waitFor(); assert.deepEqual(await places(), [true, true]);
  // So does the owner's second account, which isn't a super admin by being let in here.
  await p.evaluate((email) => { const all = JSON.parse(localStorage.mockauth), fs = JSON.parse(localStorage.mockfs); all.teacher1.email = email; fs['users/teacher1'].email = email; localStorage.mockauth = JSON.stringify(all); localStorage.mockfs = JSON.stringify(fs); }, SECOND);
  await p.goto(`${BASE}/cantonese`); await p.locator('.cy-list').waitFor(); assert.deepEqual(await places(), [true, true]); await p.getByRole('button', { name: 'All apps' }).first().click(); await menu.waitFor(); assert.doesNotMatch(await menu.innerText(), /Super Admin/); await p.keyboard.press('Escape');
}

export const cantoneseJourneys = {
  'Cantonese, on a computer: phrases are added, heard, said, corrected and deleted': (s, BASE, axe) => phrases(s, BASE, axe, false),
  'Cantonese, on a phone: phrases are added, heard, said, corrected and deleted': (s, BASE, axe) => phrases(s, BASE, axe, true),
  'Cantonese, on a computer: a practice, the progress and the sheet': (s, BASE, axe) => practice(s, BASE, axe, false),
  'Cantonese, on a phone: a practice, the progress and the sheet': (s, BASE, axe) => practice(s, BASE, axe, true),
  'Cantonese: nobody but the owner can find it': (s, BASE) => nobodyElse(s, BASE),
};
