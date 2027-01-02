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
const pic = async (p, name) => {
  if (!process.env.SMOKE_SHOT) return;
  // As sharp as the screen it is for: three times on a phone, twice on a computer.
  const { width, height } = p.viewportSize(), cdp = (p.sharper ??= await p.context().newCDPSession(p)), sharp = (deviceScaleFactor) => cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
  await sharp(width < 600 ? 3 : 2); await p.waitForTimeout(700); const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${process.env.SMOKE_SHOT}${name}.png`, Buffer.from(data, 'base64')); await sharp(0);
};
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
  const seen = new Set(), meant = new Map();
  for (let i = 0; i < 70 && !(await p.locator('.cy-over').count()); i++) {
    if (await p.locator('.cy-match').count()) {
      const [l, r] = [p.locator('.cy-tiles > div').first().getByRole('button'), p.locator('.cy-tiles > div').last().getByRole('button')], n = await l.count(); let wrong = 0; seen.add('match'); await fits(p, 'Matching', phone);
      assert.equal((await l.allInnerTexts()).join(''), '', 'only sounds on the left'); assert.match(await l.first().getAttribute('aria-label'), /^Sound 1$/);
      // The pairs that are found move to the top, side by side.
      for (let a = 0; a < n; a++) for (let c = a; c < n; c++) { await l.nth(a).click(); await r.nth(c).click(); await p.waitForTimeout(80); if (/What you heard means “.+”, not “.+”\./.test(await p.locator('.cy-matchsays').innerText())) wrong++; else break; }
      assert.ok(wrong > 0, 'none stood side by side at the start'); await p.getByText(/^[0-4] of 5 at the first try\.$/).waitFor(); await pic(p, `cantonese-match-${at}`);
      await press(p, 'Next');
    } else if (await p.locator('.cy-talk').count()) {
      seen.add('reply'); await p.locator('.cy-bar').getByRole('button', { name: 'Listen', exact: true }).click(); await p.locator('.cy-options button').first().waitFor({ timeout: 15000 }); {
        // One that was missed comes back. By then its answer was seen, so it is known.
        const asked = (await p.locator('.cy-talk').innerText()).split('\n').find((x) => /[a-z]+[1-6] /.test(x)), all = await p.locator('.cy-options button').allInnerTexts(), right = meant.get(asked), pick = Math.max(0, all.indexOf(right)); await p.locator('.cy-options button:enabled').nth(pick).click();
        const them = p.locator('.cy-talk .is-them'); await them.getByText(/^(That’s what you chose|You chose “)/).waitFor(); const said = await them.innerText(); meant.set(asked, /You chose “/.test(said) ? all.find((x) => !said.includes(`“${x}”`) && said.includes(x)) : all[pick]);
      } await press(p, 'Next');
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
  await until(p, 'nothing is waiting twice', async () => !/to practise again/.test(await p.locator('.cy-practise').innerText()) || (await p.locator('.cy-practise').innerText()) + JSON.stringify((await kept(p, 'study')).filter((x) => x.id !== 'speak').map((x) => [x.id, Object.entries(x.cards ?? {}).filter(([, c]) => !(c.due > Date.now()))])));
  await until(p, 'each card is a line, and so is the practice', async () => { const all = await kept(p, 'events'); return (all.length > before + total / 2 && all.some((e) => e.did === 'session' && !e.session.startsWith('demo'))) || [before, all.length]; });
  await press(p, 'Progress'); await p.getByRole('heading', { name: 'How well you know them' }).waitFor(); await p.getByText('Following them by ear').waitFor(); assert.equal(await p.locator('.cy-daylist li').count(), 0, 'the log is folded'); await press(p, 'Show the log'); await p.locator('.cy-daylist li').first().waitFor(); await pic(p, `cantonese-progress-${at}`); await fits(p, 'Progress', phone); await axe(p, `cantonese progress, ${at}`);
  // The made-up sheet is linked, read and unlinked.
  await press(p, 'Settings'); await p.getByText('cantonese@example.iam.gserviceaccount.com').waitFor(); await p.getByPlaceholder(/docs\.google\.com/).fill('https://docs.google.com/spreadsheets/d/made-up/edit'); await press(p, 'Open the sheet'); await press(p, 'Link this sheet');
  await until(p, 'rows come in', async () => (await kept(p, 'phrases')).some((x) => x.text === '飲茶') || 'not yet'); await pic(p, `cantonese-settings-${at}`); await fits(p, 'Settings', phone); await axe(p, `cantonese settings, ${at}`);
}

/** A part of a phrase: one syllable pressed, several dragged across or added, each playing only that part, before and after saying
 *  it, with the keyboard, and a voice whose syllables nobody knows. What plays is read from the sounds the page makes. */
async function parts(s, BASE, axe, phone) {
  const p = await open(s, BASE, phone, true), at = phone ? 'phone' : 'computer', tea = p.locator('.cy-line', { hasText: 'iced lemon tea' }), said = { voice: 0.25 * 1, mine: 0.29 };
  await p.evaluate(() => { const make = URL.createObjectURL.bind(URL); window.__played = []; URL.createObjectURL = (b) => { if (b.type === 'audio/wav') void b.arrayBuffer().then((x) => window.__played.push((x.byteLength - 44) / 2 / new DataView(x).getUint32(24, true))); return make(b); }; });
  const played = async () => { await p.waitForTimeout(250); return p.evaluate(() => window.__played.splice(0)); }, near = (got, want, what, by = 0.09) => assert.ok(got.length === want.length && got.every((x, i) => Math.abs(x - want[i]) < by), `${what}: ${JSON.stringify(got)} for ${JSON.stringify(want)}`);
  await tea.locator('.cy-item').click(); const page = p.locator('.cy-page'), cell = (n) => page.locator('.cy-cell').nth(n), bar = (name) => page.getByRole('button', { name, exact: true }); await bar('Listen').and(p.locator(':enabled')).waitFor(); await p.waitForTimeout(400);
  const chosen = () => page.locator('.cy-cell[aria-pressed="true"] .cy-jyut').allInnerTexts().then((x) => x.map((t) => t.replace(/\s/g, ''))), is = (what, ...want) => until(p, what, async () => { const x = await chosen(); return x.join() === want.join() || x; }), quiet = async () => (await page.getByRole('button', { name: /^Stop/ }).count()) + (await page.locator('.cy-acts [aria-pressed="true"]:not([aria-label^="Slow"])').count()) === 0, hint = page.getByText('Press a syllable to hear it, or drag across a few.'), stopped = () => until(p, 'it stops', async () => (await quiet()) && (await p.waitForTimeout(400), await quiet()) || 'playing');
  const part = page.locator('.cy-part b'), middle = async (n) => { const b = await cell(n).boundingBox(); return [b.x + b.width / 2, b.y + b.height * 0.7]; };
  await hint.waitFor(); await played();
  // One press: it is chosen, it plays, and the hint is gone. The next press inside lets go.
  await cell(2).click(); await is('one', 'jiu3'); near(await played(), [said.voice], 'one syllable'); assert.equal(await hint.count(), 0); await cell(2).click(); await is('let go');
  // A second press takes everything between.
  await cell(3).click(); await is('the first', 'bui1'); await played(); await cell(5).click(); await is('between', 'bui1', 'dung3', 'ning2'); near(await played(), [3 * said.voice], 'once'); await stopped(); await p.waitForTimeout(500); assert.equal(await page.getByRole('button', { name: /^Stop/ }).count(), 0, 'it isn’t said again by itself');
  // Repeat is a choice, until it is pressed again.
  const repeat = bar('Repeat bui1 dung3 ning2'); await repeat.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(3000 * said.voice * 1.6); assert.equal(await bar('Stop bui1 dung3 ning2').count(), 1, 'over and over'); assert.equal(await repeat.getAttribute('aria-pressed'), 'true'); { const frames = await Promise.all((await page.locator('.cy-cell.is-chosen').all()).map((x) => x.boundingBox())), y = (await repeat.boundingBox()).y; assert.ok(y - Math.max(...frames.map((b) => b.y + b.height)) >= 8, 'Repeat stands clear of the frame'); } await pic(p, `part-repeat-${at}`); await repeat.click(); await stopped(); assert.equal(await repeat.getAttribute('aria-pressed'), 'false'); await played();
  await bar('Listen to bui1 dung3 ning2').click(); near(await played(), [3 * said.voice], 'three of seven'); await stopped();
  await bar('Slower, bui1 dung3 ning2').click(); near(await played(), [3 * said.voice / 0.68], 'slower'); await stopped(); await bar('Slow: on, bui1 dung3 ning2').click(); await played(); await stopped();
  assert.equal((await part.innerText()).trim(), 'bui1 dung3 ning2'); await fits(p, 'A part', phone); await axe(p, `cantonese part, ${at}`); await pic(p, `part-${at}`); await p.emulateMedia({ colorScheme: 'dark' }); await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await axe(p, `cantonese part, ${at}, dark`); await pic(p, `part-${at}-dark`); await p.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  await p.keyboard.press('Escape'); await is('Escape'); await bar('Listen').click(); near(await played(), [7 * said.voice + 0.6], 'all of it', 0.2); await bar('Stop').or(bar('Listen')).first().click(); await stopped(); await played();
  // Dragged, from one line to the next on a phone. A finger that goes down the page chooses nothing.
  const [a, b] = [await middle(1), await middle(phone ? 5 : 4)];
  if (phone) {
    const cdp = await p.context().newCDPSession(p), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    const swipe = async ([x, y], [x2, y2]) => { await touch('touchStart', x, y); for (let k = 1; k <= 10; k++) { await touch('touchMove', x + (x2 - x) * Math.min(1, k / 5), y + (y2 - y) * Math.max(0, (k - 5) / 5)); await p.waitForTimeout(16); } await touch('touchEnd'); };
    await swipe(a, b); await is('dragged across two lines', 'soeng2', 'jiu3', 'bui1', 'dung3', 'ning2'); near(await played(), [5 * said.voice], 'five', 0.12);
    await p.keyboard.press('Escape'); await is('let go'); const scroll = () => p.evaluate(() => Math.max(...[...document.querySelectorAll('*')].map((e) => e.scrollTop))), was = await scroll();
    await touch('touchStart', ...a); for (let k = 1; k <= 12; k++) { await touch('touchMove', a[0] + 2, a[1] - k * 14); await p.waitForTimeout(16); } await touch('touchEnd'); await p.waitForTimeout(300); await is('a swipe up the page'); void was; await cdp.detach();
  } else {
    await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move((a[0] + b[0]) / 2, a[1]); await p.mouse.move(...b); await p.mouse.up(); await is('dragged', 'soeng2', 'jiu3', 'bui1', 'dung3'); near(await played(), [4 * said.voice], 'four', 0.12);
    await page.locator('h1').first().click(); await is('a press elsewhere');
    // The keyboard: one stop for Tab, arrows, Shift and the arrows, Enter.
    assert.equal(await page.locator('.cy-cell[tabindex="0"]').count(), 1); await page.locator('.cy-cell[tabindex="0"]').focus(); await p.keyboard.press('Home'); while (await p.evaluate(() => +document.activeElement.dataset.i) > 0) await p.keyboard.press('ArrowLeft');
    await p.keyboard.press('ArrowRight'); await is('moving chooses nothing'); await p.keyboard.press('Shift+ArrowRight'); await p.keyboard.press('Shift+ArrowRight'); await is('Shift', 'soeng2', 'jiu3', 'bui1'); await p.keyboard.press('Shift+ArrowLeft'); await is('and back', 'soeng2', 'jiu3'); assert.deepEqual(await played(), [], 'choosing makes no sound'); await p.keyboard.press('Enter'); near(await played(), [2 * said.voice], 'Enter'); await p.keyboard.press('Escape'); await is('let go'); await stopped();
  }
  // After saying it, the same part of the recording.
  const secs = await p.evaluate(() => window.__cantoneseSays({ jyutping: 'ngo5 soeng2 jiu3 bui1 dung3 ning2 caa4', text: '我想要杯凍檸茶' }));
  await page.getByRole('button', { name: /^Say it/ }).click(); await p.waitForTimeout(secs * 1000 + 900); await bar('Stop').click(); await page.locator('.cy-sum').getByText('came through', { exact: false }).or(page.locator('.cy-sum').getByText('clear', { exact: false })).first().waitFor({ timeout: 20000 }); await played();
  await cell(3).click(); await until(p, 'the voice, then the recording', async () => { const x = await p.evaluate(() => window.__played.length); return x === 2 || x; }); near(await played(), [said.voice, said.mine], 'one, then one’s own', 0.12);
  await cell(5).click(); await is('three', 'bui1', 'dung3', 'ning2'); await until(p, 'three, then one’s own', async () => (await p.evaluate(() => window.__played.length)) === 2 || 'one'); await stopped(); await played(); await bar('Listen to you, only bui1 dung3 ning2').click(); near(await played(), [3 * said.mine], 'mine', 0.15); await stopped();
  await bar('Listen to the voice, then to you, only bui1 dung3 ning2').click(); await until(p, 'both', async () => (await p.evaluate(() => window.__played.length)) === 2 || 'one'); near(await played(), [3 * said.voice, 3 * said.mine], 'both', 0.15); await stopped(); await fits(p, 'A part after a try', phone); await axe(p, `cantonese part said, ${at}`); await pic(p, `part-said-${at}`);
  // In real timing the same part is chosen, above and below.
  await bar('Real timing').click(); await until(p, 'the part in real timing', async () => (await p.locator('.cy-tcell[aria-pressed="true"]').count()) === 6 || 'other'); await pic(p, `part-timing-${at}`); await p.keyboard.press('Escape'); await until(p, 'let go in real timing', async () => (await p.locator('.cy-tcell[aria-pressed="true"]').count()) === 0 || 'chosen');
  // A voice that doesn't say where its syllables are is listened to once. If that finds nothing, no wrong piece is played.
  for (const times of ['later', 'lost']) {
    await p.evaluate((t) => { sessionStorage.setItem('mockTimes', t); const fs = JSON.parse(localStorage.mockfs); for (const k of Object.keys(fs)) if (k.includes('/sounds/')) delete fs[k]; localStorage.mockfs = JSON.stringify(fs); }, times); await p.goto(`${BASE}/cantonese?p=p1`); await cell(2).waitFor(); await bar('Listen').and(p.locator(':enabled')).waitFor();
    await cell(2).click(); if (times === 'later') await is('known now', 'jiu3'); else { await page.getByText('We don’t know where each syllable is in this voice, so you can only hear and say the whole phrase.').waitFor(); await is('nothing'); const note = await page.locator('.cy-part').boundingBox(), edge = (await page.locator('.cy-bar').or(p.locator('.cy-bar')).first().boundingBox()).y; assert.ok(note.y + note.height <= edge + 1, 'it is seen'); await fits(p, 'A voice we can’t divide', phone); await pic(p, `part-unknown-${at}`); }
    assert.equal(await p.evaluate(() => window.__cantonese.filter((x) => x.timing).length), 1, 'asked once');
  }
  await p.evaluate(() => sessionStorage.removeItem('mockTimes'));
}

/** The stand-in for the server loads with the first thing that is asked of it. */
const ready = async (p, BASE) => { await p.goto(`${BASE}/cantonese?settings`); await p.waitForFunction(() => !!window.__cantoneseSeed); };
/** What people say back: suggested when a phrase is opened, corrected, deleted and written by hand; then a short exchange, in which
 *  the answer is heard in another voice and followed by ear, and something is said back. */
async function replies(s, BASE, axe, phone) {
  const p = await open(s, BASE, phone), at = phone ? 'phone' : 'computer', part = p.getByRole('region', { name: 'What people say back' }), asks = () => p.evaluate(() => (window.__cantonese ?? []).filter((x) => x.name === 'cantoneseReplies').length);
  await ready(p, BASE);
  await p.evaluate(() => window.__cantoneseSeed(['你食咗飯未呀？', '唔使客氣', '唔該', '早晨', '聽日見'])); await p.goto(`${BASE}/cantonese`); const tea = (x) => x.text.startsWith('你食咗飯');
  await p.locator('.cy-line', { hasText: 'Have you eaten yet' }).locator('.cy-item').click(); await part.getByText('Yes, I have. And you?').waitFor(); assert.equal(await part.getByText('From AI').count(), 2); assert.equal(await asks(), 1, 'asked once, for the phrase that was opened');
  await part.getByText('You could then say ngo5 dou1 sik6 zo2', { exact: false }).waitFor();
  // Another voice says it, and the same one from then on.
  await part.getByRole('button', { name: 'Play the reply “mei6 aa3”' }).click(); await until(p, 'the second voice', async () => { const x = (await kept(p, 'sounds')).find((x) => x.text === '未呀'); return x?.voice === 'google:yue-HK-made-up-low' || x?.voice || 'none'; });
  await part.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await pic(p, `replies-phrase-${at}`); await fits(p, 'Replies', phone); await axe(p, `cantonese replies, ${at}`);
  // A correction stays and is the owner's. A wrong syllable is asked about.
  await press(p, 'Edit the reply “mei6 aa3”'); const field = (n) => part.locator('.cy-edit').getByLabel(n, { exact: true });
  await field('Jyutping').fill('mei6'); await press(p, 'Save'); await part.getByText('It needs one syllable for each character.', { exact: false }).waitFor(); await field('Jyutping').fill('mei6 aa3'); await field('English').fill('Not yet, no'); await fits(p, 'A reply being edited', phone); await axe(p, `cantonese reply edited, ${at}`); await press(p, 'Save');
  await part.getByText('Not yet, no').waitFor(); await part.getByText('Yours', { exact: true }).waitFor();
  await press(p, 'Write a reply'); await field('Cantonese').fill('聽日一齊食啦'); await field('Jyutping').fill('ting1 jat6 jat1 cai4 sik6 laa1'); await field('English').fill('Let’s eat together tomorrow'); await part.locator('.cy-edit').getByRole('combobox', { name: 'What you could say then' }).selectOption({ label: 'See you tomorrow (ting1 jat6 gin3)' }); await press(p, 'Save'); await part.getByText('Let’s eat together tomorrow').waitFor();
  await press(p, 'Edit the reply “sik6 zo2 laa3 nei5 ne1”'); await part.locator('.cy-edit').getByRole('button', { name: 'Delete' }).click(); await p.getByText('Delete the reply “sik6 zo2 laa3 nei5 ne1”?', { exact: false }).first().waitFor(); await press(p, 'Delete reply'); await part.getByText('Yes, I have. And you?').waitFor({ state: 'detached' });
  await until(p, 'the owner’s are kept', async () => { const x = (await kept(p, 'phrases')).find(tea); return (x.replies.map((r) => [r.by, r.english]).join() === 'hand,Not yet, no,hand,Let’s eat together tomorrow' && x.repliesGone.length === 1) || x.replies; });
  // One that people don't answer says so, and asks no more.
  if (phone) await p.goBack(); await p.locator('.cy-line', { hasText: 'You’re welcome' }).locator('.cy-item').click(); await part.getByText('People don’t usually say anything back to this.').waitFor();
  // Nobody has answered yet, because no phrase was met. Once they are, an exchange is there.
  await p.evaluate(() => { const fs = JSON.parse(localStorage.mockfs), id = Object.keys(fs).find((k) => k.startsWith('cantonese/')).split('/')[1], far = Date.now() + 9 * 864e5, card = { box: 3, due: far, seen: 4, right: 4, wrong: 0, last: Date.now() }; for (const k of ['say', 'hear']) fs[`cantonese/${id}/study/${k}`] = { from: 'speak', cards: { p2: { ...card } } }; localStorage.mockfs = JSON.stringify(fs); });
  await p.goto(`${BASE}/cantonese?practise=reply`); const talk = p.getByRole('region', { name: 'A short exchange' }); await talk.waitFor(); await p.locator('.cy-bar').getByRole('button', { name: 'Say it' }).and(p.locator(':enabled')).waitFor(); await fits(p, 'An exchange', phone); await pic(p, `replies-say-${at}`);
  await p.evaluate(() => import('/test/mock/cantonese.ts').catch(() => {})); await p.waitForFunction(() => !!window.__cantoneseSays);
  const secs = await p.evaluate(() => window.__cantoneseSays({ jyutping: 'nei5 sik6 zo2 faan6 mei6 aa3', text: '你食咗飯未呀' }));
  await press(p, 'Say it'); await p.getByText('Say it now.', { exact: false }).waitFor(); await p.waitForTimeout(secs * 1000 + 700); await press(p, 'Stop');
  // They answer by themselves. Nothing but the sound, and three meanings.
  const options = talk.getByRole('group', { name: 'Choose what they mean' }); await options.waitFor(); await until(p, 'the answer plays', async () => (await p.locator('.cy-bar').getByRole('button', { name: 'Stop' }).count()) === 1 || 'quiet', 8000);
  assert.equal(await options.getByRole('button').count(), 3); assert.ok(!/mei6 aa3$|未呀/.test(await talk.locator('.is-them').innerText()), 'the words are hidden'); await p.locator('.cy-bar').getByRole('button', { name: 'Listen again' }).waitFor(); await fits(p, 'The question', phone); await axe(p, `cantonese exchange, ${at}`); await pic(p, `replies-hear-${at}`);
  await options.getByRole('button', { name: 'Not yet, no' }).click(); await talk.getByText('mei6 aa3', { exact: true }).last().waitFor(); await talk.getByText('That’s what you chose.').waitFor(); await talk.getByText('It can end there.').waitFor(); await pic(p, `replies-end-${at}`);
  const cards = async (k) => (await kept(p, 'study')).find((x) => x.id === k)?.cards ?? {}, own = (await kept(p, 'phrases')).find(tea).replies.map((r) => `p2~${r.id}`);
  await until(p, 'followed by ear', async () => (await cards('hear'))[own[0]]?.seen === 1 || cards('hear')); assert.equal((await cards('hear')).p2.seen, 4, 'the phrase’s own level stays'); assert.ok(!(await cards('say'))[own[0]]);
  await until(p, 'the phrase was said well', async () => (await cards('say')).p2.said?.length === 1 || cards('say')); await press(p, 'Next'); await p.getByRole('heading', { name: 'Done for now' }).waitFor(); await pic(p, `replies-over-${at}`);
  await press(p, 'Practise more'); await talk.waitFor(); await p.locator('.cy-bar').getByRole('button', { name: 'Listen', exact: true }).click(); await options.waitFor({ timeout: 15000 }); await p.locator('.cy-bar').getByRole('button', { name: 'Listen again' }).waitFor();
  await options.getByRole('button').filter({ hasNotText: 'Let’s eat together tomorrow' }).first().click(); await talk.getByText('You chose “', { exact: false }).waitFor();
  // Something of one's own to say back: its words come when they are asked for.
  await talk.getByText('Say something back').waitFor(); await talk.getByText('See you tomorrow', { exact: true }).waitFor(); assert.ok(!(await talk.innerText()).includes('gin3')); await pic(p, `replies-back-${at}`); await press(p, 'Show'); await talk.getByText('gin3', { exact: false }).first().waitFor(); await fits(p, 'Saying something back', phone);
  const more = await p.evaluate(() => window.__cantoneseSays({ jyutping: 'ting1 jat6 gin3', text: '聽日見' })); await press(p, 'Say it'); await p.getByText('Say it now.', { exact: false }).waitFor(); await p.waitForTimeout(more * 1000 + 700); await press(p, 'Stop'); await talk.locator('.cy-sum').getByText('came through', { exact: false }).waitFor({ timeout: 20000 }); await pic(p, `replies-said-${at}`); await press(p, 'Next');
  // The last answer can be undone until the practice is left.
  await p.getByRole('link', { name: /^Back to/ }).or(p.getByRole('button', { name: /^Back to/ })).first().click(); await p.locator('.cy-line').first().waitFor();
  await until(p, 'the lines', async () => { const all = (await kept(p, 'events')).filter((e) => ['reply-heard', 'said-back', 'said'].includes(e.did)).map((e) => [e.did, e.side, e.result, !!e.reply].join()).sort(); return all.join(' | ') === 'reply-heard,hear,right,true | reply-heard,hear,wrong,true | said,say,clear,false | said-back,say,clear,false' || all; });
}

/** Saying only a part: two syllables at least, only they are listened for, and nothing else of the phrase changes. */
async function saidPart(s, BASE, axe, phone) {
  const p = await open(s, BASE, phone, true), at = phone ? 'phone' : 'computer', page = p.locator('.cy-page'), cell = (n) => page.locator('.cy-cell').nth(n), bar = (name) => page.getByRole('button', { name, exact: true }), signs = (n) => cell(n).locator('.cy-signs').innerText(), marks = (n) => cell(n).locator('.cy-signs svg, .cy-signs i').count();
  const study = async () => JSON.stringify((await kept(p, 'study')).filter((x) => x.id !== 'speak')), take = async (k) => (await kept(p, 'takes')).find((x) => x.id === `p1~${k}`), asked = () => p.evaluate(() => window.__cantonese.filter((x) => x.name === 'cantoneseHear').map((x) => x.other?.jyutping ?? 'all'));
  const speak = async (jyutping, text, name, more = {}) => { const secs = await p.evaluate((x) => window.__cantoneseSays(x), { jyutping, text, ...more }); await bar(name).click(); await bar('Stop').waitFor(); await p.waitForTimeout(secs * 1000 + 900); await bar('Stop').click(); };
  const heard = () => page.locator('.cy-sum').getByText('Listening to what you said…').waitFor({ state: 'detached' }).then(() => p.waitForTimeout(300)), wave = async () => { await p.waitForTimeout(250); return p.evaluate(() => window.__played.splice(0)); };
  await p.evaluate(() => { const make = URL.createObjectURL.bind(URL); window.__played = []; URL.createObjectURL = (b) => { if (b.type === 'audio/wav') void b.arrayBuffer().then((x) => window.__played.push((x.byteLength - 44) / 2 / new DataView(x).getUint32(24, true))); return make(b); }; });
  await p.locator('.cy-line', { hasText: 'iced lemon tea' }).locator('.cy-item').click(); await bar('Listen').and(p.locator(':enabled')).waitFor(); await p.waitForTimeout(400);
  // The whole phrase first. One syllable chosen: still the whole phrase, and it says why.
  const all = ['ngo5 soeng2 jiu3 bui1 dung3 ning2 caa4', '我想要杯凍檸茶'];
  await cell(3).click(); const secs = await p.evaluate(([jyutping, text]) => window.__cantoneseSays({ jyutping, text }), all); await bar('Say it').click(); await page.getByText('Say the whole phrase. To say only a part, choose at least two syllables.').waitFor(); await p.waitForTimeout(secs * 1000 + 900); await bar('Stop').click(); await heard();
  await until(p, 'the whole phrase is kept', async () => !!(await take('last')) || 'no'); const before = await study(), last = JSON.stringify(await take('last')), phrase = JSON.stringify((await kept(p, 'phrases')).find((x) => x.id === 'p1').tries);
  // Three of seven. dung3 is said as another word.
  await cell(3).click(); await cell(5).click(); await p.waitForTimeout(200); const only = 'Say it again, only bui1 dung3 ning2'; await bar(only).waitFor();
  await p.evaluate(() => window.__cantoneseSays({ jyutping: 'bui1 dung3 ning2', text: '杯凍檸' })); await bar(only).click(); await page.getByText('Say only bui1 dung3 ning2. Press Stop when you finish.').waitFor(); await p.waitForTimeout(700); await pic(p, `said-part-now-${at}`); await p.waitForTimeout(1100); await bar('Stop').click(); await heard();
  await until(p, 'the part is kept', async () => { const t = await take('part'); return (t?.jyutping === 'bui1 dung3 ning2' && t.part.join() === '3,5' && t.heard.length === 3) || t; }); assert.deepEqual(await asked(), ['all', 'bui1 dung3 ning2'], 'only that part was listened for');
  for (const n of [0, 1, 2, 6]) { assert.equal((await signs(n)).trim(), '', 'nothing is said of the rest'); assert.equal(await marks(n), 0); assert.ok(!/Sound|Not heard/.test(await cell(n).getAttribute('aria-label'))); } for (const n of [3, 4, 5]) assert.ok((await marks(n)) + (await signs(n)).trim().length > 0, 'the part is told of');
  await fits(p, 'A part was said', phone); await axe(p, `cantonese said part, ${at}`); await p.mouse.move(4, 300); await pic(p, `said-part-${at}`); await p.emulateMedia({ colorScheme: 'dark' }); await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await axe(p, `cantonese said part, ${at}, dark`); await pic(p, `said-part-${at}-dark`); await p.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  // You and Both play the part's recording.
  await wave(); await bar('Listen to you, only bui1 dung3 ning2').click(); let x = await wave(); assert.ok(x.length === 1 && x[0] > 3 * 0.29 - 0.08 && x[0] < 3 * 0.29 + 0.16 + 0.08, `you: ${x}`); await until(p, 'it stops', async () => (await page.getByRole('button', { name: /^Stop/ }).count()) === 0 || 'playing'); await p.keyboard.press('Escape'); await bar('Listen to the voice, then to you').click(); await until(p, 'both', async () => (await p.evaluate(() => window.__played.length)) === 2 || 'one'); x = await wave(); assert.ok(Math.abs(x[0] - 0.75) < 0.15 && x[1] < 2.2, `both: ${x}`); await until(p, 'it stops', async () => (await page.getByRole('button', { name: /^Stop/ }).count()) === 0 || 'playing');
  // Nothing about the phrase has changed, and either try can be seen again.
  assert.equal(await study(), before, 'no level and no date'); assert.equal(JSON.stringify(await take('last')), last); assert.equal(JSON.stringify((await kept(p, 'phrases')).find((x) => x.id === 'p1').tries), phrase);
  const which = page.getByRole('group', { name: 'Which try is shown' }).or(page.getByRole('radiogroup', { name: 'Which try is shown' })); await which.getByText('Whole phrase').click(); await until(p, 'all seven are told of', async () => { for (let n = 0; n < 7; n++) if (!((await marks(n)) + (await signs(n)).trim().length)) return n; return true; });
  await p.reload(); await cell(0).waitFor(); await which.waitFor(); await pic(p, `said-part-both-${at}`); await which.getByText('bui1 dung3 ning2').click(); await until(p, 'the part again', async () => ((await marks(0)) === 0 && (await marks(3)) + (await signs(3)).trim().length > 0) || 'not');
  const line = (await kept(p, 'events')).filter((e) => e.did === 'said-part'); assert.equal(line.length, 1); assert.deepEqual([line[0].text, line[0].jyutping, line[0].level, line[0].phrase], ['杯凍檸', 'bui1 dung3 ning2', undefined, 'p1']); assert.ok(['clear', 'some parts unclear'].includes(line[0].result), line[0].result);
  // Where the voice's times aren't known, a part isn't offered.
  await p.evaluate(() => { sessionStorage.setItem('mockTimes', 'lost'); const fs = JSON.parse(localStorage.mockfs); for (const k of Object.keys(fs)) if (k.includes('/sounds/')) delete fs[k]; localStorage.mockfs = JSON.stringify(fs); }); await p.goto(`${BASE}/cantonese?p=p1`); await bar('Listen').and(p.locator(':enabled')).waitFor(); await cell(3).click(); await page.getByText('so you can only hear and say the whole phrase.', { exact: false }).waitFor(); assert.equal(await page.getByRole('button', { name: /only/ }).count(), 0); await p.evaluate(() => sessionStorage.removeItem('mockTimes'));
}

/** Numbers by ear: typed and chosen, right and wrong, in two voices, each sound made once; and what comes of it in Progress. */
async function numbers(s, BASE, axe, phone) {
  const p = await open(s, BASE, phone, true), at = phone ? 'phone' : 'computer', bar = p.locator('.cy-bar'), log = async () => (await kept(p, 'events')).filter((e) => e.did === 'number').sort((a, b) => a.at - b.at), made = async () => (await kept(p, 'sounds')).filter((x) => x.phrase === '');
  await press(p, 'Numbers and prices by ear'); const card = p.locator('.cy-paper'), big = card.locator('.cy-bigplay'), box = card.getByRole('textbox'); await big.and(p.locator(':enabled')).waitFor(); await fits(p, 'A number', phone);
  const truth = async () => { const n = await p.evaluate(() => window.__cantonese.filter((x) => x.number).length); void n; return (await p.evaluate(() => window.__cantonese.filter((x) => x.number).at(-1).number)); }, asked = new Set();
  // Nothing is given away before the answer, and something that is no number is asked about.
  let now = await truth(); assert.ok(!(await card.innerText()).includes(now.text) && !(await card.innerText()).includes(now.jyutping)); await press(p, 'Check'); await card.getByText('Type what you hear first.').waitFor(); await box.fill('abc'); await press(p, 'Check'); await card.getByText('We can’t read that as a number.', { exact: false }).waitFor();
  await axe(p, `cantonese number, ${at}`); await box.fill(''); await pic(p, `numbers-ask-${at}`);
  for (let k = 0; k < 10; k++) {
    await big.or(bar.getByRole('button', { name: 'Listen again' })).first().waitFor(); await p.waitForFunction((n) => window.__cantonese.filter((x) => x.number).length > n || document.querySelector('.cy-bigplay:not(:disabled)'), asked.size); await card.locator('.cy-bigplay:enabled').waitFor(); now = await truth(); asked.add(now.text);
    if (k === 3) { await card.getByRole('button', { name: 'Choose', exact: true }).click(); await card.locator('.is-numbers button').first().waitFor(); assert.equal(await card.locator('.is-numbers button').count(), 4); await fits(p, 'Four to choose from', phone); await axe(p, `cantonese number choices, ${at}`); await pic(p, `numbers-choose-${at}`); await card.locator('.is-numbers button').first().click(); }
    else if (k > 3) await card.locator('.is-numbers button').first().click();
    else { await box.fill(k ? '7' : '3'); if (phone) await press(p, 'Check'); else { await p.keyboard.press('Enter'); } }
    await card.locator('.cy-numsays').waitFor(); assert.ok((await card.innerText()).includes(now.text), 'the words are there once it is answered'); if (k === 1) { await fits(p, 'The answer', phone); await axe(p, `cantonese number answered, ${at}`); await pic(p, `numbers-answer-${at}`); }
    if (phone || k % 2) await bar.getByRole('button', { name: 'Next', exact: true }).click(); else { await p.locator('body').click({ position: { x: 4, y: 300 } }); await p.keyboard.press('Enter'); }
  }
  await p.getByRole('heading', { name: 'Done for now' }).waitFor(); await fits(p, 'The end', phone); { const b = await p.locator('.cy-overlist').boundingBox(); assert.ok(b.x >= 0 && b.x + b.width <= p.viewportSize().width, 'the list is no wider than the page'); } await axe(p, `cantonese numbers over, ${at}`); await pic(p, `numbers-over-${at}`);
  await until(p, 'ten lines', async () => (await log()).length === 10 || (await log()).length); const all = await log(), lines = all.map((e) => e.result); assert.ok(all.every((e) => e.side === 'hear' && !e.phrase && e.number.kind && (e.result === 'right' || e.number.given)), JSON.stringify(all.slice(0, 2))); assert.ok(lines.every((x) => ['right', 'wrong'].includes(x)));
  const sounds = await made(); assert.equal(sounds.length, 10); assert.equal(new Set(sounds.map((x) => x.voice)).size, 2, 'the two voices take turns');
  const study = (await kept(p, 'study')).find((x) => x.id === 'numbers'); assert.equal(Object.values(study.kinds).reduce((n, x) => n + x.seen, 0), 10); assert.ok(Object.values(study.kinds).every((x) => x.level === 1));
  // Only one kind, if that is what is wanted.
  await p.getByRole('button', { name: 'Buses', exact: true }).click(); await card.getByText('Which bus?').waitFor(); await p.goto(`${BASE}/cantonese?stats`); const part = p.locator('section', { has: p.getByRole('heading', { name: 'Numbers by ear' }) }); await part.getByText('up to $20').waitFor(); await part.scrollIntoViewIfNeeded(); await pic(p, `numbers-progress-${at}`); await fits(p, 'Progress', phone); await axe(p, `cantonese progress numbers, ${at}`);
}

/** That a phrase was used with someone: a tick, a line on how it went, and Undo. It changes no level. */
async function used(s, BASE, axe, phone) {
  const p = await open(s, BASE, phone, true), at = phone ? 'phone' : 'computer', own = async () => (await kept(p, 'phrases')).find((x) => x.text === '早晨').used ?? [], part = p.locator('.cy-used'), before = JSON.stringify((await kept(p, 'study')).filter((x) => x.id !== 'speak'));
  await p.locator('.cy-line', { hasText: 'zou2 san4' }).locator('.cy-item').click(); await part.getByRole('button', { name: 'I used this with someone' }).click(); await part.getByText('Once, today').waitFor(); await part.getByRole('button', { name: 'I used this with someone' }).click(); await part.getByText('Twice, last today').waitFor();
  await part.getByRole('button', { name: 'Undo' }).click(); await part.getByText('Once, today').waitFor(); await until(p, 'one is left', async () => (await own()).length === 1 || own());
  await part.getByRole('button', { name: 'How did it go?' }).click(); await part.getByLabel('How it went').fill('The doorman said it back'); await p.keyboard.press('Enter'); await part.getByText('The doorman said it back', { exact: false }).waitFor(); await until(p, 'the line is kept', async () => (await own())[0].note === 'The doorman said it back' || own());
  await part.scrollIntoViewIfNeeded(); await p.waitForTimeout(200); await fits(p, 'Used with someone', phone); await axe(p, `cantonese used, ${at}`); await pic(p, `used-${at}`); assert.equal(JSON.stringify((await kept(p, 'study')).filter((x) => x.id !== 'speak')), before, 'no level changes');
  // After a say practice too, once the answer is there.
  await p.goto(`${BASE}/cantonese?practise=say`); await p.locator('.cy-bar').getByRole('button', { name: 'Show' }).waitFor(); assert.equal(await part.count(), 0, 'not before the answer'); await p.locator('.cy-bar').getByRole('button', { name: 'Show' }).click(); await part.getByRole('button', { name: 'I used this with someone' }).click(); await part.getByText(/^(Once,|Twice, last) today/).waitFor(); await fits(p, 'Used, in a practice', phone); await part.getByRole('button', { name: 'Undo' }).click(); await until(p, 'it was undone', async () => { const n = (await kept(p, 'phrases')).reduce((n, x) => n + (x.used?.length ?? 0), 0); return n === 1 || n; });
  await p.goto(`${BASE}/cantonese?stats`); const list = p.locator('section', { has: p.getByRole('heading', { name: 'Used with someone' }) }); await list.getByText('1 phrase, once in all.').waitFor(); await list.getByText('Today. The doorman said it back').waitFor(); await list.scrollIntoViewIfNeeded(); await pic(p, `used-progress-${at}`); await axe(p, `cantonese progress used, ${at}`);
}

/** Another super admin and another teacher find nothing: the page is the ordinary one for a place that isn't there. */
/** A phone lets a sound start only within a moment of a press, or from a player that has played before. A new phrase's sound
 *  takes longer than that to make: it is still heard with one press, and is kept, so the next press makes nothing. */
async function slowVoice(s, BASE) {
  await open(s, BASE, true);
  const d = await s.ctx.browser().newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, storageState: await s.ctx.storageState() }), p = await d.newPage();
  await p.addInitScript(() => {
    sessionStorage.setItem('mockVoiceWait', '2500');
    let pressed = -1e9; const may = new WeakSet(), play = HTMLMediaElement.prototype.play; window.__heard = []; window.__refused = 0;
    for (const e of ['click', 'keydown']) window.addEventListener(e, () => { pressed = performance.now(); }, true);
    HTMLMediaElement.prototype.play = function () {
      if (!may.has(this) && (window.__never || performance.now() - pressed > 1000)) { window.__refused++; return Promise.reject(new DOMException('Not allowed', 'NotAllowedError')); }
      may.add(this); this.addEventListener('playing', () => window.__heard.push(this.duration), { once: true }); return play.call(this);
    };
  });
  await p.goto(`${BASE}/dev.html?cantonese`); await p.waitForURL('**/cantonese'); await p.locator('.cy-list').waitFor();
  const add = async (words) => { await p.getByLabel('New phrases').fill(words); await p.getByRole('button', { name: /^Add/ }).first().tap(); }, heard = () => p.evaluate(() => window.__heard.filter((x) => x > 0.2).length);
  await add('聽日見'); const row = p.locator('.cy-line', { hasText: 'See you tomorrow' }).first(), button = row.locator('.cy-play'); await row.getByText('ting1 jat6 gin3').waitFor();
  await button.tap(); await until(p, 'a sound that took its time isn’t heard', async () => (await heard()) === 1);
  const made = (await kept(p, 'sounds')).filter((x) => x.text === '聽日見'); assert.equal(made.length, 1, 'kept once');
  await until(p, 'still playing', async () => (await button.getAttribute('aria-label')).startsWith('Play'));
  await button.tap(); await until(p, 'not heard again', async () => (await heard()) === 2, 2000); assert.equal((await kept(p, 'sounds')).find((x) => x.text === '聽日見').made, made[0].made, 'the kept sound is used');
  await d.close();
}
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
  'Cantonese, on a computer: a part of a phrase is chosen and heard by itself': (s, BASE, axe) => parts(s, BASE, axe, false),
  'Cantonese, on a phone: a part of a phrase is chosen and heard by itself': (s, BASE, axe) => parts(s, BASE, axe, true),
  'Cantonese, on a computer: people answer, and the answer is followed by ear': (s, BASE, axe) => replies(s, BASE, axe, false),
  'Cantonese, on a phone: people answer, and the answer is followed by ear': (s, BASE, axe) => replies(s, BASE, axe, true),
  'Cantonese, on a computer: numbers and prices are followed by ear': (s, BASE, axe) => numbers(s, BASE, axe, false),
  'Cantonese, on a phone: numbers and prices are followed by ear': (s, BASE, axe) => numbers(s, BASE, axe, true),
  'Cantonese, on a computer: a phrase was used with someone': (s, BASE, axe) => used(s, BASE, axe, false),
  'Cantonese, on a phone: a phrase was used with someone': (s, BASE, axe) => used(s, BASE, axe, true),
  'Cantonese, on a computer: only a part of a phrase is said': (s, BASE, axe) => saidPart(s, BASE, axe, false),
  'Cantonese, on a phone: only a part of a phrase is said': (s, BASE, axe) => saidPart(s, BASE, axe, true),
  'Cantonese, on a phone: a voice that takes its time is heard with one press, and kept': (s, BASE) => slowVoice(s, BASE),
  'Cantonese: nobody but the owner can find it': (s, BASE) => nobodyElse(s, BASE),
};
