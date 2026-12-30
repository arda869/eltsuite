// A recording keeps itself in My Files (src/media/SoundEditor.tsx, keeper.ts): when recording stops, when a sound is
// uploaded and after each change. Never a second copy, never over somebody else's, and never into a lesson by itself.
import assert from 'node:assert/strict';
import { choose, says, wav } from './recording-editor.mjs';
import { fakeMic, openSaved, button, DIALOGUE } from './recording-everyday.mjs';

const fs = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('mockfs')));
// What is in My Files, with the sound behind each: its version, where its pieces start, how many there are, its tracks.
const kept = async (p, name = /./) => {
  const all = await fs(p);
  return Object.entries(all).filter(([k, v]) => k.startsWith('users/teacher1/archive/') && name.test(v.name) && !v.deletedAt).map(([k, row]) => {
    const at = row.home.classId.startsWith('user:') ? `users/${row.home.classId.slice(5)}/media/` : `classes/${row.home.classId}/media/`, m = all[at + row.home.mediaId];
    return { id: k.split('/').pop(), row, m, pieces: Object.keys(all).filter((x) => x.startsWith(at + row.home.mediaId + '_p')).length, project: m?.project && JSON.parse(m.project) };
  });
};
const until = async (p, ok, what) => { for (let k = 0; k < 120; k++) { const list = await kept(p); if (ok(list) && list.every((x) => x.project || !x.row.tracks || (x.m?.tracksComing && list.length > 1 && x.row.name === 'Two pages'))) return list; // its sound goes up first, then its tracks
    await p.waitForTimeout(250); } throw Error(`never: ${what}. ${JSON.stringify((await kept(p)).map((x) => [x.row.name, x.m?.v, x.pieces]))}`); };
const tracksKept = async (p) => Object.entries(await fs(p)).filter(([k, v]) => /^users\/teacher1\/media\/[^_]+$/.test(k) && /\(track\)$/.test(v.title ?? '')).length;
const clean = (p) => p.evaluate(() => { const all = JSON.parse(localStorage.getItem('mockfs')); for (const k of Object.keys(all)) if (/^users\/teacher1\/(archive|media)\//.test(k)) delete all[k]; localStorage.setItem('mockfs', JSON.stringify(all)); });
const editor = (p) => p.locator('.sx .sx-tl').waitFor({ timeout: 30000 }).catch(async (e) => { throw Error(`the editor didn’t open: ${p.url()} ${(await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 400)}`, { cause: e }); });
const ask = (p) => p.locator('.ask[role="dialog"], .ask-scrim [role="dialog"], .ask-scrim .ask').first();
const noSave = async (p) => { assert.equal(await p.locator('.sx-bar').getByRole('button', { name: /save/i }).count(), 0, 'there is no Save'); assert.doesNotMatch(await p.locator('.sx-bar').innerText(), /\bsav(e|ed|ing)\b/i); };
async function fresh(p, base) {
  await p.goto(`${base}/media/recording/new?as=teacher`);
  const start = button(p, 'Start recording'), old = button(p, 'Start again'); await start.or(old).first().waitFor({ timeout: 30000 });
  if (await old.count()) { await old.click(); await start.waitFor(); }
}
async function record(p, ms = 1500) { await fakeMic(p); await p.evaluate(() => localStorage.setItem('ll.countIn', 'off')); await button(p, 'Start recording').click(); await button(p, 'Stop recording').or(button(p, 'Stop')).first().waitFor({ timeout: 20000 }); await p.waitForTimeout(ms); }
const stopIt = (p) => button(p, 'Stop recording').or(button(p, 'Stop')).first().click();
const upload = (p, name, seconds = 2) => p.locator('input[type=file]').setInputFiles({ name: name + '.wav', mimeType: 'audio/wav', buffer: wav(seconds) });
const split = async (p) => { await p.keyboard.press('Escape'); await p.locator('.sx-clip:not(.sfx)').last().click({ position: { x: 40, y: 10 } }); await p.keyboard.press('s'); };
const mark = (p) => p.locator('.ed-mark .suite-icon').last();

export async function keepsItself(s, base, axe, out) {
  const { p } = s; await p.setViewportSize({ width: 1440, height: 900 }); await clean(p);
  // Stop, and it is there: a sensible name, its sound and its one track. Nobody pressed anything.
  await fresh(p, base); await record(p); await stopIt(p); await editor(p);
  const words = 'Could you explain that?'; // its first words, once the script is there
  let [one] = await until(p, (l) => l.length === 1, 'the recording in My Files');
  [one] = await until(p, ([x]) => x.row.name === words && x.project?.sources.length === 1, 'its first words as its name'); assert.equal(one.project.sources.length, 1); assert(one.pieces > 0); assert.equal(one.row.kept, true);
  await p.waitForFunction((n) => document.querySelector('.sx-name').value === n, words);
  await noSave(p); await axe(p, 'Recording editor: a recording that keeps itself', out);
  assert.match(p.url(), new RegExp(`/media/recording/${one.id}`), 'a reload opens this one');

  // Several changes together go up once, over the same file: no second file, no second track, none of the old sound left.
  await p.evaluate(() => { window.ups = 0; const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'mockfs') window.ups++; return set.call(this, k, v); }; });
  await p.keyboard.press('Escape'); await p.keyboard.press('Home');
  const clip = p.locator('.sx-clip:not(.sfx)').first(); await clip.click({ position: { x: 15, y: 12 } });
  for (let k = 0; k < 4; k++) await button(p, 'Undo').isEnabled().then(async () => { await p.locator('.sx-pane input[type=range]').first().press('ArrowRight'); await p.waitForTimeout(150); });
  const v0 = one.m.v ?? 0;
  [one] = await until(p, ([x]) => (x.m.v ?? 0) !== v0, 'the change in My Files');
  await p.waitForTimeout(4000);
  const list = await kept(p); assert.equal(list.length, 1); assert.equal(list[0].m.v, one.m.v, 'four small changes, one new version');
  assert.equal(list[0].pieces, list[0].m.parts, 'the old sound went'); assert.equal(await tracksKept(p), 1, 'its track went up once');

  // Its name, and words: the same sound stays where it is.
  const first = list[0].m.first;
  await p.locator('.sx-name').fill('Morning news'); await p.keyboard.press('Tab');
  [one] = await until(p, ([x]) => x.row.name === 'Morning news', 'the new name');
  assert.equal(one.m.first, first, 'a new name sends no sound'); assert.equal(one.m.title, 'Morning news');

  // Leaving asks nothing, and nothing is offered the next time.
  await mark(p).click(); await p.waitForURL(/\/media$/); assert.equal(await ask(p).count(), 0);
  await p.locator('.af-row, .af-card', { hasText: 'Morning news' }).first().waitFor();
  await fresh(p, base); assert.equal(await button(p, 'Carry on').count(), 0);

  // Uploaded and left at once: it is there, under its own name, with nothing asked.
  await upload(p, 'Bus stop'); await editor(p); await mark(p).click(); await p.waitForURL(/\/media$/, { timeout: 60000 });
  await p.getByText('“Bus stop” is in My Files.').waitFor();
  assert.equal((await kept(p, /Bus stop/)).length, 1);

  // Undone straight away: the take stays in My Files, and leaving asks nothing. Recorded again, the first take’s track goes.
  await clean(p); await fresh(p, base); await record(p, 900); await stopIt(p); await editor(p); await until(p, (l) => l.length === 1, 'the take');
  await p.waitForFunction(() => !/Writing the script/.test(document.body.innerText)); await p.locator('.sx-tl').click({ position: { x: 600, y: 300 } });
  for (let k = 0; k < 4 && await p.locator('.sx-clip:not(.sfx)').count(); k++) { await p.keyboard.press('Control+z'); await p.waitForTimeout(150); }
  await p.waitForFunction(() => !document.querySelector('.sx-clip:not(.sfx)')); await p.waitForTimeout(3500);
  const undone = await kept(p); assert.equal(undone.length, 1); assert(undone[0].pieces > 0, 'an undone take is never emptied out of My Files');
  await button(p, 'Record a new track').click(); await button(p, 'Stop recording').waitFor(); await p.waitForTimeout(900); await button(p, 'Stop recording').click();
  await until(p, ([x]) => (x.m.v ?? 0) !== (undone[0].m.v ?? 0), 'the second take'); assert.equal(await tracksKept(p), 2);
  await mark(p).click(); await p.waitForURL(/\/media$/); for (let k = 0; k < 40 && await tracksKept(p) !== 1; k++) await p.waitForTimeout(100);
  assert.equal(await tracksKept(p), 1); assert.equal((await kept(p)).length, 1);

  // A song: its two parts are files of their own, once. A later change takes their place.
  await clean(p); const [singer, band, ...rest] = DIALOGUE.tracks;
  await openSaved(p, base, s.demo, { ...DIALOGUE, tracks: [{ ...singer, songRole: 'vocals' }, { ...band, songRole: 'instrumental' }, ...rest] }, { name: 'Rain song' }); await editor(p);
  const parts = async () => (await kept(p, /^Rain song · /)).map((x) => [x.row.name, x.row.home.mediaId, x.m.v ?? 0]).sort();
  await split(p); await until(p, (l) => l.length === 3, 'the song’s parts'); await p.waitForTimeout(1500); const a = await parts(); assert.equal(a.length, 2);
  await p.locator('.sx-clip:not(.sfx)').last().click({ position: { x: 8, y: 10 } }); await p.keyboard.press('Delete');
  for (let k = 0; k < 80 && (await parts())[0]?.[2] === a[0][2]; k++) await p.waitForTimeout(250);
  await p.waitForTimeout(1500); const b = await parts(); assert.deepEqual(b.map((x) => x.slice(0, 2)), a.map((x) => x.slice(0, 2)), 'the same two files'); assert(b.every((x, k) => x[2] > a[k][2]), 'with the new sound');
}

// Closed at once with a slow connection: the next page is there straight away and the rest goes up behind it, once, also
// when the browser is closed half-way. Opened again too soon, it waits for its tracks.
export async function goesOnClosed(s, base, axe, out) {
  const { p } = s; await p.setViewportSize({ width: 1440, height: 900 }); await clean(p);
  const slowly = (delay) => p.evaluate((d) => d ? sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'set', path: 'users/teacher1/media/', count: 99, delay: d }])) : sessionStorage.removeItem('mockfs-faults'), delay);
  const panel = p.getByRole('region', { name: 'Uploads and downloads' });
  await fresh(p, base); await slowly(5000); await upload(p, 'Night train', 4); await editor(p);
  const t = Date.now(); await mark(p).click(); await p.waitForURL(/\/media$/, { timeout: 60000 }); const took = Date.now() - t;
  assert.equal((await kept(p)).filter((x) => x.project).length, 0, 'the page didn’t wait for the upload'); assert(took < 4500, `closed in ${took} ms`);
  await panel.getByText('Night train').waitFor(); assert.match(await panel.innerText(), /Uploading 1 file/); await axe(p, 'Media Editor: a recording goes up behind the page', out);
  await p.locator('.af-row, .af-card', { hasText: 'Night train' }).first().dblclick({ timeout: 60000 }); await editor(p);
  const [one] = await kept(p); assert.equal(one.project.sources.length, 1, 'opened with its track, not without it');
  await p.waitForFunction(() => !document.querySelector('.fj'));

  // The browser closes while the sound is going up, and again while its track is.
  for (const [name, when] of [['Paper boat', () => p.waitForTimeout(300)], ['Red kite', async () => { for (let k = 0; k < 100 && !(await kept(p, /Red kite/)).length; k++) await p.waitForTimeout(100); }]]) {
    await fresh(p, base); await slowly(4000); await upload(p, name, 4); await editor(p); await mark(p).click(); await p.waitForURL(/\/media$/, { timeout: 60000 }); await when();
    assert.equal((await kept(p)).filter((x) => x.row.name === name && x.project).length, 0); await slowly(0); await p.goto(`${base}/files?as=teacher`);
    const mine = (await until(p, (l) => l.some((x) => x.row.name === name && x.project), `${name}, after the browser was closed`)).filter((x) => x.row.name === name);
    assert.equal(mine.length, 1); assert.equal(mine[0].project.sources.length, 1); assert.equal(mine[0].pieces, mine[0].m.parts);
    await p.getByText(`“${name}” is in My Files.`).waitFor(); assert.equal((await kept(p, new RegExp(name))).length, 1, 'one, not two');
  }
  await fresh(p, base); assert.equal(await button(p, 'Carry on').count(), 0, 'nothing is left behind');

  // Opened in a second page while its tracks are on their way: it says so, saves over nothing, and opens when they are here.
  await clean(p); const q = await p.context().newPage(); await q.setViewportSize({ width: 1440, height: 900 });
  await fresh(p, base); await slowly(6000); await upload(p, 'Two pages', 4); await editor(p);
  let two; for (let k = 0; k < 160 && !(two = (await kept(p))[0]); k++) await p.waitForTimeout(100);
  assert.equal(two.m.tracksComing, true); assert(!two.project);
  await q.goto(`${base}/media/recording/${two.id}?as=teacher`); const heading = q.getByRole('heading', { name: 'The tracks of this recording are still arriving' });
  await heading.waitFor({ timeout: 30000 }); assert.equal(await q.locator('.sx .sx-tl').count(), 0); await axe(q, 'Recording editor: tracks still arriving', out);
  if (process.env.SMOKE_SHOT) await q.screenshot({ path: process.env.SMOKE_SHOT + '-arriving.png' });
  await editor(q); [two] = await kept(p); assert.equal(two.project.sources.length, 1); assert(!two.m.tracksComing, 'the mark goes with the last track'); assert.equal((await kept(p)).length, 1);
  await slowly(0); await p.goto(`${base}/files?as=teacher`);
  // The page it was made in never came back: one track, by choice, and beside the first, which stays as it is.
  await p.evaluate(({ at }) => { const all = JSON.parse(localStorage.getItem('mockfs')); delete all[at].project; all[at].tracksComing = true; localStorage.setItem('mockfs', JSON.stringify(all)); }, { at: `users/teacher1/media/${two.row.home.mediaId}` });
  const before = JSON.stringify((await kept(p))[0].m);
  await q.goto(`${base}/media/recording/${two.id}?as=teacher`); await heading.waitFor({ timeout: 30000 }); await button(q, 'Open as one track').click(); await editor(q);
  await q.getByText('What you change is kept as a new recording').waitFor(); await split(q);
  const pair = await until(p, (l) => l.length === 2 && l.some((x) => x.project), 'its own recording').catch(async () => kept(p)); assert.equal(pair.length, 2);
  assert.equal(JSON.stringify(pair.find((x) => x.id === two.id).m), before, 'the first is untouched'); await q.close();
}

const line = (p, on) => p.evaluate((v) => { Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => v }); window.dispatchEvent(new Event(v ? 'online' : 'offline')); }, on);
export async function notKept(s, base, axe, out) {
  const { p } = s; await p.setViewportSize({ width: 1440, height: 900 }); await clean(p);
  // Offline: it says where the work is, once, and leaving says so too.
  await fresh(p, base); await line(p, false); await upload(p, 'Harbour'); await editor(p);
  await says(p, /You’re offline\. Your work is in this browser for now, and goes to My Files when you’re connected again\./);
  assert(await p.evaluate(() => { const b = document.querySelector('.conn-banner'); return !b || document.querySelector('.ed-note').getBoundingClientRect().bottom <= b.getBoundingClientRect().top; }), 'the two notes stand clear of each other');
  await axe(p, 'Recording editor: offline', out);
  await mark(p).click(); await ask(p).waitFor();
  assert.match(await ask(p).innerText(), /Leave before your work is in My Files\?[\s\S]*Your work stays in this browser on this computer for 30 days\./);
  await axe(p, 'Recording editor: leaving before it is kept', out);
  await button(p, 'Stay here').click(); assert.equal((await kept(p)).length, 0);
  // Connected again: there, by itself, and the words go.
  await line(p, true); await until(p, (l) => l.length === 1, 'kept once connected'); await p.waitForFunction(() => !/offline/.test(document.querySelector('.ed-note')?.textContent ?? ''));

  // Left while offline: offered again, with its sound, and then kept.
  await fresh(p, base); await line(p, false); await upload(p, 'Lighthouse'); await editor(p); await mark(p).click(); await ask(p).waitFor(); await button(p, 'Leave').click(); await p.waitForURL(/\/media$/);
  assert.equal((await kept(p, /Lighthouse/)).length, 0);
  await p.goto(`${base}/media/recording/new?as=teacher`); await button(p, 'Carry on').click(); await editor(p);
  const [back] = (await until(p, (l) => l.some((x) => x.row.name === 'Lighthouse'), 'the one that was left')).filter((x) => x.row.name === 'Lighthouse'); assert.equal(back.project.sources.length, 1);

  // The connection goes half-way through sending: nothing half-made is in My Files, and one is there in the end.
  await fresh(p, base);
  await p.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'set', path: 'users/teacher1/media/', count: 99, delay: 400, code: 'unavailable' }])));
  await upload(p, 'Ferry', 3); await editor(p); await says(p, /We couldn’t save your work in My Files\. It’s in this browser, and we’ll keep trying\./);
  assert.equal((await kept(p, /Ferry/)).length, 0);
  await p.evaluate(() => sessionStorage.removeItem('mockfs-faults')); await line(p, true); await until(p, (l) => l.some((x) => x.row.name === 'Ferry'), 'the second try');
  await p.waitForTimeout(500); assert.equal((await kept(p, /Ferry/)).length, 1);

  // No space left: what to do about it. The sound is safe here.
  await fresh(p, base);
  await p.evaluate(async () => { const f = await import('/test/mock/firestore.ts'); await f.setDoc(f.doc({}, 'accounts', 'teacher1'), { over: true }, { merge: true }); sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'set', path: 'users/teacher1/media/', count: 99, code: 'permission-denied' }])); });
  await upload(p, 'Station'); await editor(p); await says(p, /Your space is full, so your work is only in this browser for now\. Delete something in My Files, and we’ll save your work there\./);
  await p.evaluate(async () => { sessionStorage.removeItem('mockfs-faults'); const f = await import('/test/mock/firestore.ts'); await f.setDoc(f.doc({}, 'accounts', 'teacher1'), { over: false }, { merge: true }); });
  await line(p, true); await until(p, (l) => l.some((x) => x.row.name === 'Station'), 'room again');
}

export async function twoPlaces(s, base, axe, out) {
  const { p, demo } = s; await p.setViewportSize({ width: 1440, height: 900 }); await clean(p);
  await fresh(p, base); await upload(p, 'Weather'); await editor(p);
  const [w] = await until(p, (l) => l.length === 1, 'Weather');

  // Open in two tabs: the second one never goes over what the first one kept.
  const q = await p.context().newPage(); await q.setViewportSize({ width: 1440, height: 900 });
  await q.goto(`${base}/media/recording/${w.id}?as=teacher`); await editor(q);
  await split(p); const [mine] = await until(p, ([x]) => (x.m.v ?? 0) !== (w.m.v ?? 0), 'the first tab’s change');
  await split(q); await says(q, /This recording was changed somewhere else\. What you’ve done here is only in this browser\./);
  assert.equal((await kept(p))[0].m.v, mine.m.v); await axe(q, 'Recording editor: changed in another tab', out);
  await button(q, 'Save as a new recording').click(); const both = await until(p, (l) => l.length === 2, 'the second tab’s own');
  assert.deepEqual(both.map((x) => x.row.name).sort(), ['Weather', 'Weather (2)']); assert.equal(both.find((x) => x.id === w.id).m.v, mine.m.v);
  await q.close();

  // Put in a lesson while it is open: from then on a change waits for the teacher.
  const media = await p.evaluate(async ({ id, demo }) => {
    const a = await import('/src/lib/archive.ts'), f = await import('/test/mock/firestore.ts'), item = await a.archiveGet('teacher1', id), media = await a.mediaIn('teacher1', item, demo.classId);
    await f.setDoc(f.doc({}, 'classes', demo.classId, 'items', demo.itemId, 'tasks', 'weather'), { kind: 'task', order: 92, title: 'Forecast', content: { type: 'doc', content: [{ type: 'media', attrs: { media, kind: 'audio' } }] } });
    return media;
  }, { id: w.id, demo });
  const copy = async () => (await fs(p))[`classes/${demo.classId}/media/${media}`], was = JSON.stringify(await copy());
  await p.locator('.sx-clip:not(.sfx)').last().click({ position: { x: 15, y: 10 } }); await p.keyboard.press('Delete');
  const update = p.locator('.sx-tools').getByRole('button', { name: 'Update lessons' }); await update.waitFor({ timeout: 30000 });
  await axe(p, 'Recording editor: a change that waits for its lessons', out);
  assert.equal(JSON.stringify(await copy()), was, 'the lesson has the sound it had'); assert.equal((await kept(p, /^Weather$/))[0].m.v, mine.m.v);
  await update.click(); await ask(p).waitFor(); assert.match(await ask(p).innerText(), /Save the new version in 1 place\?[\s\S]*“Forecast”/); await button(p, 'Cancel').click();
  assert.equal(JSON.stringify(await copy()), was);
  await update.click(); await ask(p).waitFor(); await button(ask(p), 'Save').click(); await p.getByText('“Weather” is in My Files.').waitFor({ timeout: 60000 });
  assert.notEqual(JSON.stringify(await copy()), was);

  // One that a lesson in My Files plays from there.
  const own = await openSaved(p, base, demo, DIALOGUE, { seconds: 6, name: 'Two friends', goto: false });
  await p.evaluate(async (id) => { const a = await import('/src/lib/archive.ts'), f = await import('/test/mock/firestore.ts'), item = await a.archiveGet('teacher1', id); await f.setDoc(f.doc({}, 'sharedDocs', 'own-lesson'), { owner: 'teacher1', kind: 'lesson', title: 'Friends', members: {}, memberIds: ['teacher1'] }); await f.setDoc(f.doc({}, 'sharedDocs', 'own-lesson', 'tasks', 't'), { title: 'Listen', order: 0, content: { type: 'doc', content: [{ type: 'media', attrs: { media: item.home.mediaId } }] } }); }, own);
  await p.goto(`${base}/media/recording/${own}?as=teacher`); await editor(p); await update.waitFor(); assert(await update.isDisabled());

  // Deleted in another tab: it isn't brought back over the teacher's head, and nothing is lost.
  await fresh(p, base); await upload(p, 'Old tram'); await editor(p); const [tram] = (await until(p, (l) => l.some((x) => x.row.name === 'Old tram'), 'Old tram')).filter((x) => x.row.name === 'Old tram');
  await p.evaluate(async (id) => (await import('/src/lib/archive.ts')).archiveRemove('teacher1', id), tram.id);
  await split(p); await says(p, /This recording was deleted somewhere else\. What you’ve done here is only in this browser\./);
  assert.equal((await kept(p, /Old tram/)).length, 0); await button(p, 'Save as a new recording').click(); await until(p, (l) => l.some((x) => x.row.name === 'Old tram'), 'kept again');

  // Go back to how it was when it was opened, and Undo.
  await p.goto(`${base}/media/recording/${(await kept(p, /Old tram/))[0].id}?as=teacher`); await editor(p); const n = await p.locator('.sx-clip:not(.sfx)').count();
  await split(p); await p.waitForFunction((k) => document.querySelectorAll('.sx-clip:not(.sfx)').length > k, n); await choose(p, 'File', 'Go back to the version you opened');
  await p.waitForFunction((k) => document.querySelectorAll('.sx-clip:not(.sfx)').length === k, n);
}

// Made for a task: it is in My Files like any other, and Add puts it in the task. Gone back from, it stays in My Files.
export async function fromTask(s, base, axe, out) {
  const { p, demo } = s; await p.setViewportSize({ width: 1440, height: 900 }); await clean(p);
  await p.evaluate(async ({ classId, itemId }) => { const f = await import('/test/mock/firestore.ts'); await f.setDoc(f.doc({}, 'classes', classId, 'items', itemId, 'tasks', 'with-sound'), { kind: 'task', order: 93, title: 'With a sound', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Listen to this.' }] }] } }); }, demo);
  await p.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher&task=with-sound`);
  const words = p.locator('.ProseMirror', { hasText: 'Listen to this.' }).first(); await words.waitFor({ timeout: 30000 });
  const open = async () => {
    await words.click(); await p.keyboard.press('End'); await p.keyboard.type('/sound'); await p.waitForTimeout(400); await p.keyboard.press('Enter');
    await p.getByText('Record your voice here and edit it.').or(p.getByRole('tab', { name: 'Record' })).or(p.getByRole('button', { name: /^Record/ })).first().click({ timeout: 15000 });
    const ed = p.getByRole('dialog', { name: 'Recording editor' }); await ed.waitFor(); return ed;
  };
  const inTask = async () => JSON.stringify((await fs(p))[`classes/${demo.classId}/items/${demo.itemId}/tasks/with-sound`].content);
  let ed = await open(); await ed.locator('input[type=file]').setInputFiles({ name: 'Tram.wav', mimeType: 'audio/wav', buffer: wav(2) }); await ed.locator('.sx-tl').waitFor();
  const [tram] = await until(p, (l) => l.length === 1, 'Tram'); assert.equal(tram.row.home.classId, demo.classId);
  await axe(p, 'Recording editor: made for a task', out);
  await ed.locator('.ed-mark .suite-icon').click(); await ed.waitFor({ state: 'detached' });
  assert(!(await inTask()).includes(tram.row.home.mediaId)); assert.equal((await kept(p)).length, 1);
  if (await p.getByRole('dialog').count()) await p.keyboard.press('Escape');
  await words.click(); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type('Listen to this. ');
  ed = await open(); if (await button(p, 'Start again').count()) assert.fail('nothing was left unsaved');
  await ed.locator('input[type=file]').setInputFiles({ name: 'Bus.wav', mimeType: 'audio/wav', buffer: wav(2) }); await ed.locator('.sx-tl').waitFor();
  await ed.getByRole('button', { name: 'Add to the task', exact: true }).click(); await ed.waitFor({ state: 'detached', timeout: 60000 });
  const bus = (await until(p, (l) => l.some((x) => x.row.name === 'Bus'), 'Bus')).filter((x) => x.row.name === 'Bus'); assert.equal(bus.length, 1); assert(bus[0].row.usedAt > 0);
  for (let k = 0; k < 40 && !(await inTask()).includes(bus[0].row.home.mediaId); k++) await p.waitForTimeout(250);
  assert((await inTask()).includes(bus[0].row.home.mediaId), 'it is in the task');
}
