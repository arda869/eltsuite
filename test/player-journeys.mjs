// The one player for sound, as learners and teachers use it: its size, its keys, one sound at a time, and the bar at the
// foot of a task that keeps a recording at hand while the learner is at the questions.
import assert from 'node:assert/strict';

const WORDS = [{ t: 0, e: 3.8, who: 'Ana', text: 'Where did you go on Sunday?' }, { t: 4, e: 7.8, who: 'Ben', text: 'We went to the harbour.' }, { t: 8, e: 11.8, who: 'Ana', text: 'Was it cold there?' }, { t: 12, e: 15.8, who: 'Ben', text: 'Yes, but the sun came out.' }];
/** A lesson with a recording above its questions, one inside a line, and a task without any. */
export async function lesson(p, demo, { type = 'lesson', plays = 0, script = WORDS, mode = 'karaoke', seconds = 16, style = 'adult', caught = false } = {}) {
  return p.evaluate(async ({ demo, type, plays, script, mode, seconds, style, caught }) => {
    const { saveSound } = await import('/src/lib/archive.ts'), { encodeMp3 } = await import('/src/lib/audioEncode.ts'), r = 8000;
    const tone = (f) => encodeMp3(Float32Array.from({ length: r * seconds }, (_, i) => Math.sin((i * f) / r) * 0.3), r, 'small');
    const one = (await saveSound(demo.classId, await tone(1400), { title: 'At the harbour', script, duration: seconds })).mediaId, two = (await saveSound(demo.classId, await tone(2100), { title: 'The second talk', script: [], duration: seconds })).mediaId;
    await new Promise((x) => setTimeout(x, 300));
    const fs = JSON.parse(localStorage.mockfs), root = `classes/${demo.classId}/items/heard`, text = (t) => ({ type: 'text', text: t }), para = (...a) => ({ type: 'paragraph', content: a.map((x) => (typeof x === 'string' ? text(x) : x)) }), gap = (id) => ({ type: 'gap', attrs: { id, answers: [] } });
    const media = (id, title, scriptMode) => ({ type: 'media', attrs: { media: id, kind: 'audio', title, scriptMode, plays, ...(caught ? { caught } : {}) } });
    fs[`classes/${demo.classId}`].lessonStyle = style;
    fs[root] = { type, title: 'Sunday', order: 700, hidden: false, locked: false, mode: 'online', taskCount: 3, createdAt: Date.now() };
    const task = (id, order, title, content) => { fs[`${root}/tasks/${id}`] = { kind: 'task', title, instructions: 'Listen and answer.', order, hidden: false, locked: false, content: { type: 'doc', content } }; };
    task('one', 0, 'The harbour', [media(one, 'At the harbour', mode), ...Array.from({ length: 24 }, (_, i) => para(`Question ${i + 1}: what did they say? `, gap('g' + i))), media(two, 'The second talk', 'none')]);
    task('two', 1, 'In a line', [para('Listen to Ben ', { type: 'inlineMedia', attrs: { media: one, kind: 'audio', title: 'At the harbour', scriptMode: mode, plays, size: 'm' } }, ' and write what he says. '), para('He says ', gap('z1'), '.')]);
    task('three', 2, 'Your turn', [para('Where do you go on Sundays? ', gap('y1'))]);
    fs[`${root}/tasks/one/private/key`] = Object.fromEntries(Array.from({ length: 24 }, (_, i) => ['g' + i, { kind: 'gap', answers: ['x'] }]));
    localStorage.mockfs = JSON.stringify(fs);
    return { one, two };
  }, { demo, type, plays, script, mode, seconds, style, caught });
}
export const patch = (p, path, more) => p.evaluate(({ path, more }) => { const fs = JSON.parse(localStorage.mockfs); fs[path] = { ...fs[path], ...more }; localStorage.mockfs = JSON.stringify(fs); window.dispatchEvent(new StorageEvent('storage', { key: 'mockfs' })); }, { path, more });
const secs = (t) => t.split(':').reduce((m, x) => m * 60 + Number(x), 0);
export const at = (row) => row.locator('.mp-now').first().innerText().then(secs);
export const row = (p, name) => p.locator(`.mp[aria-label="${name}"]`);
export const plays = (p, name, on = true) => p.locator(`.mp[aria-label="${name}"] .mp-play[aria-label^="${on ? 'Pause' : 'Play'}"]`).waitFor();
/** Every sound the page has made, so a test can hear how many are on. */
export const listen = (ctx) => ctx.addInitScript(() => { window.__sounds = []; const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function (...a) { if (!window.__sounds.includes(this)) window.__sounds.push(this); return play.apply(this, a); }; window.__on = () => window.__sounds.filter((x) => !x.paused && !x.ended && !/^data:audio\/wav/.test(x.currentSrc)).length; });

export const playerJourneys = ({ session, axe, BASE, out }) => {
  const as = async (b, opts, seed) => { const s = await session(b, { as: 'Mia' }), { p, demo } = s; await listen(s.ctx); const made = await lesson(p, demo, seed), uid = await p.evaluate(() => sessionStorage.getItem('mockuid')); await p.setViewportSize(opts); p.setDefaultTimeout(60000); const open = async (task) => { await p.goto(`${BASE}/learn/heard?task=${task}`); await p.locator('.mp-play, .task-title').first().waitFor({ timeout: 90000 }); }; return { ...s, made, uid, open }; };
  return {
    'The player: one row that stays the same size, the arrow keys, and Say that again': async (b) => {
      const s = await as(b, { width: 1000, height: 700 }), { p } = s;
      for (const width of [1000, 320]) {
        await p.setViewportSize({ width, height: 700 }); await s.open('one');
        const mp = row(p, 'At the harbour'), q = p.getByText('Question 1:'), top = () => q.evaluate((e) => Math.round(e.getBoundingClientRect().top)), box = () => mp.evaluate((e) => Math.round(e.getBoundingClientRect().height)), rest = [await top(), await box()];
        assert.equal(await mp.locator('.mp-row').evaluate((e) => e.offsetHeight), 44); assert.equal(await mp.locator('.mp-time').innerText(), '0:16');
        await p.getByRole('button', { name: 'Play At the harbour' }).click(); await plays(p, 'At the harbour'); await p.waitForFunction(() => /0:0[1-9]/.test(document.querySelector('.mp-now')?.textContent));
        assert.equal(rest[1], 44, `${width}: one row before Play`); const line = width === 320 ? 52 : 36; await p.waitForFunction((h) => document.querySelector('.mp').offsetHeight === h, 44 + line);
        assert.deepEqual([await top(), await box()], [rest[0] + line, 44 + line], `${width}: only the line being said opens`);
        await mp.locator('.mp-play').click(); await plays(p, 'At the harbour', false); assert.equal(await box(), 44 + line, `${width}: it stays while paused`); await mp.locator('.mp-play').click(); await plays(p, 'At the harbour');
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}: wider than the screen`); await axe(p, `The player while it plays at ${width} px`, out);
      }
      await p.setViewportSize({ width: 1000, height: 700 }); await s.open('one'); const mp = row(p, 'At the harbour'), play = mp.locator('.mp-play');
      await play.click(); await plays(p, 'At the harbour'); await play.focus();
      await p.keyboard.press('ArrowRight'); const on = await at(mp); assert.ok(on >= 5, `Right: ${on}`); await p.keyboard.press('ArrowLeft'); assert.ok((await at(mp)) < on - 2, 'Left goes back');
      await mp.getByRole('button', { name: 'Back 5 seconds' }).click(); assert.ok((await at(mp)) <= 3);
      // In an answer the arrows and Space belong to the writing.
      const field = p.locator('.gap-input, .frame-body input[type=text]').first(); await field.click(); const was = await at(mp); await field.pressSequentially('a b'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); assert.equal(await field.inputValue(), 'a b'); assert.ok((await at(mp)) >= was, 'an arrow in an answer moved the recording'); assert.equal(await p.locator('.task-title').innerText(), 'The harbour');
      // Say that again: back to where the line began, and from its first second to the line before.
      const slider = mp.getByRole('slider', { name: 'Place in the recording' }), again = mp.getByRole('button', { name: 'Say that again' });
      await slider.focus(); while ((await at(mp)) < 5) await p.keyboard.press('ArrowRight'); while ((await at(mp)) < 6) await p.waitForTimeout(100);
      if ((await at(mp)) < 8) { await again.click(); const t = await at(mp); assert.ok(t >= 4 && t <= 5, `again: ${t}`); }
      await play.click(); await plays(p, 'At the harbour', false); assert.match(await slider.getAttribute('aria-valuetext'), /^\d+ seconds? of 16 seconds$/);
      // No times, no such button.
      const other = row(p, 'The second talk'); await other.scrollIntoViewIfNeeded(); await other.locator('.mp-play').click(); await plays(p, 'The second talk'); assert.equal(await other.getByRole('button', { name: 'Say that again' }).count(), 0); assert.equal(await other.getByRole('button', { name: 'Back 5 seconds' }).count(), 1);
      return s;
    },
    'The player: one sound at a time, and a press before it is here plays it when it is': async (b) => {
      const s = await as(b, { width: 1000, height: 900 }), { p } = s; await s.open('one');
      const first = row(p, 'At the harbour'), second = row(p, 'The second talk');
      await first.locator('.mp-play').click(); await plays(p, 'At the harbour'); await p.waitForFunction(() => window.__on() === 1);
      await second.scrollIntoViewIfNeeded(); await second.locator('.mp-play').click(); await plays(p, 'The second talk'); await first.locator('.mp-play[aria-label^="Play"]').waitFor(); assert.equal(await p.evaluate(() => window.__on()), 1, 'two recordings at once');
      // A flashcard, a sample or a sound of a word takes its turn too.
      await p.evaluate(async () => { const { playShort } = await import('/src/lib/oneSound.ts'); const bytes = new Uint8Array(44 + 16000), v = new DataView(bytes.buffer), w = (i, t) => [...t].forEach((c, k) => { bytes[i + k] = c.charCodeAt(0); }); w(0, 'RIFF'); v.setUint32(4, 16036, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, 16000, true); await playShort(new Audio(URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })))); });
      await plays(p, 'The second talk', false); assert.equal(await p.evaluate(() => window.__on()), 1);
      // Not here yet: it is never grey, the press shows it is coming, and it plays by itself when it is here.
      await p.evaluate((path) => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'get', path, count: 40, delay: 2500 }])), `classes/${s.demo.classId}/media/${s.made.one}`);
      await s.open('one'); const play = first.locator('.mp-play'); await play.waitFor(); assert.ok(await play.isEnabled()); await play.click(); assert.match(await play.getAttribute('aria-label'), /^Pause/); await first.locator('.mp-play.starting').waitFor(); assert.equal(await p.evaluate(() => window.__on()), 0);
      await p.waitForFunction(() => window.__on() === 1); await first.locator('.mp-play:not(.starting)').waitFor(); await p.waitForFunction(() => /0:0[1-9]/.test(document.querySelector('.mp-now')?.textContent)); await p.evaluate(() => sessionStorage.removeItem('mockfs-faults'));
      return s;
    },
    'The player: while the learner is at the questions, a thin bar keeps the recording at hand': async (b) => {
      const s = await as(b, { width: 390, height: 760 }, { seconds: 90 }), { p, demo } = s, bar = p.locator('.sf'), root = `classes/${demo.classId}/items/heard`;
      for (const size of [{ width: 390, height: 760 }, { width: 1100, height: 700 }]) {
        await p.setViewportSize(size); await s.open('one'); const mp = row(p, 'At the harbour'); await mp.locator('.mp-play').click(); await plays(p, 'At the harbour'); assert.equal(await bar.count(), 0, 'no bar while the player is in sight');
        await p.locator('.frame-body .gap-input, .frame-body input[type=text]').last().scrollIntoViewIfNeeded(); await bar.waitFor(); await axe(p, `The bar at the foot at ${size.width} px`, out);
        // It stands on the foot and covers neither its buttons nor the last answer.
        const m = await p.evaluate(() => { const r = (x) => document.querySelector(x).getBoundingClientRect(), b = r('.sf'), f = r('.frame-foot'); return { h: b.height, gap: Math.abs(b.bottom - f.top), wide: document.documentElement.scrollWidth <= innerWidth }; }); assert.ok(m.h === 44 && m.gap < 1.5 && m.wide, JSON.stringify(m));
        const last = p.getByText('Question 24:'); await last.evaluate((e) => e.scrollIntoView({ block: 'end' })); const over = await last.evaluate((e) => { const r = e.getBoundingClientRect(), x = document.elementFromPoint(r.left + 20, r.top + r.height / 2); return !!x?.closest('.sf'); }); assert.ok(!over, 'the bar is over the last question');
        await bar.getByRole('button', { name: 'Pause At the harbour' }).click(); await bar.getByRole('button', { name: 'Play At the harbour' }).click(); await bar.getByRole('button', { name: 'Back 5 seconds' }).click();
        // Another task: it goes on, and its name comes back to it.
        await p.getByRole('button', { name: /^Next/ }).last().click(); await p.locator('.task-title', { hasText: 'In a line' }).waitFor(); await p.getByRole('button', { name: /^Next/ }).last().click(); await p.locator('.task-title', { hasText: 'Your turn' }).waitFor(); await bar.waitFor(); assert.equal(await p.evaluate(() => window.__on()), 1);
        await bar.getByRole('button', { name: 'At the harbour', exact: true }).click(); await p.locator('.task-title', { hasText: 'The harbour' }).waitFor(); await bar.waitFor({ state: 'detached' }); await plays(p, 'At the harbour'); await p.waitForFunction(() => document.activeElement?.classList.contains('mp-play'));
        // Close stops it.
        await p.locator('.frame-body .gap-input, .frame-body input[type=text]').last().scrollIntoViewIfNeeded(); await bar.getByRole('button', { name: 'Close' }).click(); await bar.waitFor({ state: 'detached' }); assert.equal(await p.evaluate(() => window.__on()), 0);
      }
      // The teacher locks its task: it stops. So does leaving the lesson.
      await s.open('one'); await row(p, 'At the harbour').locator('.mp-play').click(); await plays(p, 'At the harbour'); await p.getByRole('button', { name: /^Next/ }).last().click(); await bar.waitFor(); await patch(p, `${root}/tasks/one`, { locked: true }); await bar.waitFor({ state: 'detached' }); assert.equal(await p.evaluate(() => window.__on()), 0);
      await patch(p, `${root}/tasks/one`, { locked: false }); await s.open('one'); await row(p, 'At the harbour').locator('.mp-play').click(); await plays(p, 'At the harbour'); await p.evaluate(() => { history.pushState({}, '', '/'); dispatchEvent(new PopStateEvent('popstate')); }); await p.waitForFunction(() => !document.querySelector('.task-frame') && window.__on() === 0);
      return s;
    },
    'The player: a longer recording goes on from its place, a slower voice keeps its pitch, and the headphones’ buttons work': async (b) => {
      const s = await as(b, { width: 1000, height: 800 }, { seconds: 90 }), { p } = s; const mp = row(p, 'At the harbour'), slider = mp.getByRole('slider', { name: 'Place in the recording' });
      await s.ctx.addInitScript(() => { window.__keys = {}; const set = MediaSession.prototype.setActionHandler; MediaSession.prototype.setActionHandler = function (n, f) { if (f) window.__keys[n] = f; else delete window.__keys[n]; return set.call(this, n, f); }; });
      await s.open('one'); await mp.locator('.mp-play').click(); await plays(p, 'At the harbour'); await mp.locator('.mp-play').focus(); for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowRight');
      assert.deepEqual(await p.evaluate(() => [navigator.mediaSession.metadata.title, navigator.mediaSession.playbackState, Object.keys(window.__keys).sort().join()]), ['At the harbour', 'playing', 'pause,play,seekbackward']);
      const was = await at(mp); await p.evaluate(() => window.__keys.seekbackward()); assert.ok((await at(mp)) < was - 2); await p.evaluate(() => window.__keys.pause()); await plays(p, 'At the harbour', false); await p.evaluate(() => window.__keys.play()); await plays(p, 'At the harbour');
      await mp.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: 'A little slower' }).click(); assert.deepEqual(await p.evaluate(() => window.__sounds.filter((x) => !x.paused).map((x) => [x.playbackRate, x.preservesPitch])), [[0.85, true]]); await p.getByRole('button', { name: 'Normal', exact: true }).click(); await p.keyboard.press('Escape');
      await mp.locator('.mp-play').click(); await plays(p, 'At the harbour', false); const left = await at(mp); assert.ok(left >= 20);
      // The page is opened again: it says where it is, and goes on from there.
      await s.open('one'); await mp.locator('.mp-time', { hasText: `Carry on from 0:${left}` }).waitFor(); await mp.locator('.mp-play').click(); await plays(p, 'At the harbour'); assert.ok((await at(mp)) >= left);
      // Nearly at its end: the next time it begins again.
      await slider.focus(); while ((await at(mp)) < 87) await p.keyboard.press('ArrowRight'); await plays(p, 'At the harbour', false); assert.equal(await p.evaluate(() => navigator.mediaSession.metadata), null); await s.open('one'); await mp.locator('.mp-time', { hasText: /^1:30$/ }).waitFor();
      // In a line of text its name isn’t shown, so the lock screen doesn’t say it either.
      await s.open('two'); await p.locator('.mp-inline .mp-play').click(); await p.waitForFunction(() => navigator.mediaSession.metadata?.title === 'Recording');
      return s;
    },
    'The player: the number of plays is kept after a reload, a slip costs nothing, and a teacher gives one more': async (b) => {
      const s = await as(b, { width: 1000, height: 800 }, { plays: 2, seconds: 12 }), { p, demo } = s; const mp = row(p, 'At the harbour'), left = (t) => mp.locator('.mp-plays', { hasText: t }).waitFor(), id = `classes/${demo.classId}/plays/one_${s.made.one}_${s.uid}`, saved = () => p.evaluate((x) => JSON.parse(localStorage.mockfs)[x]?.n ?? 0, id);
      await s.open('one'); await left('2 plays left');
      // A slip of the finger.
      await mp.locator('.mp-play').click(); await plays(p, 'At the harbour'); await p.waitForTimeout(1500); await mp.locator('.mp-play').click(); await plays(p, 'At the harbour', false); await left('2 plays left'); assert.equal(await saved(), 0);
      // Heard for five seconds: it counts, once, and pausing doesn’t use another.
      await mp.locator('.mp-play').click(); await left('1 play left'); assert.equal(await saved(), 1); await mp.locator('.mp-play').click(); await plays(p, 'At the harbour', false); await mp.locator('.mp-play').click(); await plays(p, 'At the harbour'); assert.equal(await saved(), 1);
      await p.reload(); await left('1 play left'); await mp.locator('.mp-play').click(); await left('Last play'); await left('No plays left'); assert.equal(await mp.locator('.mp-play').isDisabled(), true); assert.equal(await mp.evaluate((e) => e.offsetHeight), 44); assert.equal(await saved(), 2);
      await p.reload(); await left('No plays left'); assert.equal(await mp.locator('.mp-play').isDisabled(), true);
      // The teacher, at this learner’s answers.
      const t = await s.ctx.newPage(); t.setDefaultTimeout(60000); await t.goto(`${BASE}/trust`); await t.evaluate((uid) => sessionStorage.setItem('mockuid', uid), await t.evaluate((c) => JSON.parse(localStorage.mockfs)[`classes/${c}`].teacherId, demo.classId));
      await patch(p, `classes/${demo.classId}/answers/one_${s.uid}`, { learnerUid: s.uid, learnerId: await p.evaluate(({ c, u }) => JSON.parse(localStorage.mockfs)[`classes/${c}/members/${u}`].learnerId, { c: demo.classId, u: s.uid }), itemId: 'heard', taskId: 'one', responses: { g0: 'x' }, checked: true, score: 1, total: 24, updatedAt: Date.now() });
      await t.goto(`${BASE}/class/${demo.classId}?tab=reports`); await t.getByRole('button', { name: /^Mia.*’s answers in “Sunday”/ }).first().click(); const box = t.locator('.detail-dialog'); await box.getByText('2 of 2 plays used').waitFor(); await axe(t, 'The plays a learner has used, for the teacher', out);
      await box.getByRole('button', { name: 'Give one more play of At the harbour' }).click(); await box.getByText('2 of 3 plays used').waitFor(); await t.close();
      await left('1 play left'); await mp.locator('.mp-play').click(); await plays(p, 'At the harbour'); return s;
    },
    'The player: the teacher plays for every device, sees whose sound is ready, and has a large Play': async (b) => {
      const s = await as(b, { width: 1000, height: 800 }), { p, demo } = s, c = `classes/${demo.classId}`; await patch(p, c, { liveAudio: 'together' });
      const teacherId = await p.evaluate((x) => JSON.parse(localStorage.mockfs)[x].teacherId, c); await patch(p, `${c}/live/state`, { teaching: true, itemId: 'heard', taskId: 'one', teacherName: 'Arda', teacherUid: teacherId, updatedAt: Date.now() });
      const t = await s.ctx.newPage(); t.setDefaultTimeout(90000); await t.setViewportSize({ width: 1300, height: 800 }); await t.goto(`${BASE}/trust`); await t.evaluate((uid) => sessionStorage.setItem('mockuid', uid), teacherId);
      await t.goto(`${BASE}/class/${demo.classId}/lesson/heard?task=one`); const desk = row(t, 'At the harbour'); await desk.waitFor();
      await patch(p, `${c}/presence/other`, { name: 'Leo Marsh', learnerId: 'zz', itemId: 'heard', taskId: 'one', at: Date.now() });
      await s.open('one'); const mine = row(p, 'At the harbour'); await mine.getByText('You’ll hear it here when they press play').waitFor(); assert.equal(await mine.locator('.mp-play').isDisabled(), true);
      await p.mouse.click(500, 40); // touched once: the browser lets the sound play
      const ready = desk.locator('.mp-ready button'); await ready.filter({ hasText: '1 of 2 ready' }).waitFor(); await ready.click(); const who = t.getByRole('dialog', { name: 'Whose sound is ready' }); await who.getByText('Leo Marsh').waitFor(); assert.equal(await who.getByText('Mia').count(), 0); await axe(t, 'Whose sound is ready, while teaching', out); await t.keyboard.press('Escape');
      // A larger Play, only because the teacher chose it.
      const h = () => desk.locator('.mp-play').evaluate((e) => e.offsetHeight); assert.equal(await h(), 44); await desk.hover(); await desk.getByRole('button', { name: 'More' }).click(); await t.getByRole('switch', { name: 'Large Play button' }).click(); await t.keyboard.press('Escape'); assert.equal(await h(), 80); if (process.env.SHOT_DIR) await t.screenshot({ path: `${process.env.SHOT_DIR}/teach-big.png` });
      const writes = await p.evaluate(() => { window.__said = 0; const set = Storage.prototype.setItem; let was = JSON.parse(localStorage.mockfs); Storage.prototype.setItem = function (k, v) { if (k === 'mockfs') { const now = JSON.parse(v), key = Object.keys(now).find((x) => x.includes('/presence/') && now[x].sound !== undefined); if (key && JSON.stringify(now[key]) !== JSON.stringify(was[key])) window.__said++; was = now; } return set.call(this, k, v); }; return 0; }); assert.equal(writes, 0);
      // One press: both play, together. The sign gives its place to the wave.
      await desk.locator('.mp-play').click(); await plays(t, 'At the harbour'); await plays(p, 'At the harbour'); assert.equal(await desk.locator('.mp-ready').count(), 0); await p.waitForTimeout(3000); assert.ok(Math.abs((await at(desk)) - (await at(mine))) <= 1, 'not in step');
      await desk.locator('.mp-play').click(); await plays(t, 'At the harbour', false); await mine.locator('.mp-play[aria-label^="Play"]').waitFor(); assert.ok((await p.evaluate(() => window.__said)) <= 1, 'presence was written again and again'); await t.close();
      return s;
    },
    'The player: in an exam and with a number of plays, everyone hears the same': async (b) => {
      const s = await as(b, { width: 1000, height: 800 }, { plays: 2 }), { p, demo } = s; await s.open('one');
      const mp = row(p, 'At the harbour'), slider = mp.getByRole('slider', { name: 'Place in the recording' });
      const same = async (what) => {
        await mp.locator('.mp-play').click(); await plays(p, 'At the harbour'); await p.waitForTimeout(600);
        for (const name of ['Back 5 seconds', 'Say that again']) assert.equal(await mp.getByRole('button', { name }).count(), 0, `${what}: ${name}`);
        const r = await slider.boundingBox(); await slider.click({ position: { x: r.width * 0.9, y: 15 }, force: true }); assert.ok((await at(mp)) < 6, `${what}: it was moved`); await mp.locator('.mp-play').focus(); await p.keyboard.press('ArrowRight'); assert.ok((await at(mp)) < 7, `${what}: a key moved it`);
        await mp.getByRole('button', { name: 'More' }).click(); await p.getByRole('dialog', { name: 'Speed, volume and more' }).waitFor(); assert.equal(await p.getByRole('group', { name: 'Speed' }).count(), 0, `${what}: speeds`); assert.equal(await p.getByRole('switch', { name: 'Pause after each line' }).count(), 0); assert.equal(await p.getByRole('slider', { name: 'Volume' }).count(), 1); await p.keyboard.press('Escape');
      };
      await same('two plays');
      await lesson(p, demo, { type: 'exam' }); await patch(p, `classes/${demo.classId}/items/heard`, { exam: { minutes: null } });
      await s.open('one').catch(() => {}); const start = p.getByRole('button', { name: /^Start/ }); if (await start.count()) { await start.first().click(); const sure = p.getByRole('dialog').getByRole('button', { name: /^Start/ }); if (await sure.count()) await sure.click(); }
      await mp.waitFor(); await same('an exam');
      // As often as they like, but still an exam: nothing is counted for the class.
      await p.evaluate((k) => { const fs = JSON.parse(localStorage.mockfs); fs[k].content.content[0].attrs.plays = 0; localStorage.mockfs = JSON.stringify(fs); }, `classes/${demo.classId}/items/heard/tasks/one`); await s.open('one'); await mp.locator('.mp-play').click(); await plays(p, 'At the harbour'); await p.waitForTimeout(9500);
      assert.deepEqual(await p.evaluate(() => Object.keys(JSON.parse(localStorage.mockfs)).filter((k) => k.includes('/replays/'))), []);
      return s;
    },
    'The player: in a test nobody sees the script, whatever the recording is set to, until their results are out': async (b) => {
      const s = await as(b, { width: 1000, height: 800 }, { type: 'exam', plays: 1, seconds: 6 }), { p, demo } = s, item = `classes/${demo.classId}/items/heard`, mp = row(p, 'At the harbour'), WORD = /Where did you go on Sunday|We went to the harbour/;
      await patch(p, item, { exam: { minutes: null, test: true } });
      const closed = async (what) => { await p.waitForTimeout(700); assert.doesNotMatch(await p.locator('body').innerText(), WORD, what); assert.equal(await p.getByRole('button', { name: /script/i }).count(), 0, `${what}: a button for the script`); };
      for (const mode of ['karaoke', 'button', 'after']) {
        await p.evaluate(({ item, mode, plays }) => { const fs = JSON.parse(localStorage.mockfs); const a = fs[`${item}/tasks/one`].content.content[0].attrs; a.scriptMode = mode; a.plays = plays; localStorage.mockfs = JSON.stringify(fs); }, { item, mode, plays: mode === 'after' ? 1 : 0 });
        await s.open('one').catch(() => {}); const start = p.getByRole('button', { name: 'Start the test' }); await start.or(mp).first().waitFor(); if (await start.count()) await start.click();
        await mp.locator('.mp-play').click(); await plays(p, 'At the harbour'); await closed(`${mode}, while it plays`);
        if (mode === 'karaoke' && process.env.PICTURES) await p.screenshot({ path: `${process.env.PICTURES}test-no-script.png` });
      }
      await mp.getByText('No plays left').waitFor(); await closed('with no plays left');
      await p.setViewportSize({ width: 390, height: 780 }); await p.reload(); await mp.getByText('No plays left').waitFor(); await closed('on a phone');
      // In a line, and the page a printed code opens.
      await p.setViewportSize({ width: 1000, height: 800 }); await p.evaluate((item) => { const fs = JSON.parse(localStorage.mockfs); for (const n of fs[`${item}/tasks/two`].content.content[0].content) if (n.attrs) Object.assign(n.attrs, { scriptMode: 'karaoke', plays: 0 }); localStorage.mockfs = JSON.stringify(fs); }, item);
      await s.open('two'); await mp.locator('.mp-play').click(); await plays(p, 'At the harbour'); await closed('in a line');
      const qr = await s.ctx.newPage(); await qr.goto(`${BASE}/play/${demo.classId}/${s.made.one}?i=heard&t=one`); await qr.locator('.mp-play').click(); await qr.waitForTimeout(1500); assert.doesNotMatch(await qr.locator('body').innerText(), WORD, 'the page of a printed code'); await qr.close();
      // Their results are out: the recording's own setting is back.
      await patch(p, item, { examReleased: true }); await patch(p, `classes/${demo.classId}/examRuns/i_heard_${s.uid}`, { submittedMs: Date.now() }); await s.open('two');
      await mp.locator('.mp-play').click(); await p.getByText(WORD).first().waitFor();
      return s;
    },
    'The player: I didn’t catch that, kept for the teacher, and heard again when the answers are in': async (b) => {
      const s = await as(b, { width: 390, height: 780 }, { plays: 2, caught: true, seconds: 20 }), { p, demo } = s, mp = row(p, 'At the harbour'), c = `classes/${demo.classId}`, id = (k) => `${c}/${k}/one_${s.made.one}_${s.uid}`, saved = (k = 'caught') => p.evaluate((x) => JSON.parse(localStorage.mockfs)[x] ?? null, id(k)), press = mp.getByRole('button', { name: 'I didn’t catch that' });
      await s.open('one'); assert.equal(await press.count(), 0, 'before Play there is only the row');
      await mp.locator('.mp-play').click(); await plays(p, 'At the harbour'); await mp.getByText('Your teacher will see what you mark.').waitFor(); assert.equal(await mp.getByRole('button', { name: 'Say that again' }).count(), 0);
      await p.waitForFunction(() => /0:0[5-9]/.test(document.querySelector('.mp-now')?.textContent)); const tall = () => mp.locator('.mp-row').evaluate((e) => [e.offsetHeight, e.scrollWidth <= e.clientWidth].join()); assert.equal(await tall(), '44,true'); await axe(p, 'I didn’t catch that, on a phone', out);
      // Pressed twice by a nervous thumb: one moment. The sound goes on.
      await press.click(); await mp.getByRole('button', { name: 'Marked' }).click(); await plays(p, 'At the harbour'); assert.equal(await mp.locator('.mp-dot').count(), 1); const one = await saved(); assert.equal(Object.keys(one.m).length, 1); assert.deepEqual(Object.keys(one).sort(), ['at', 'itemId', 'm', 'media', 'taskId', 'uid']); assert.equal(one.uid, s.uid);
      assert.equal(await mp.getByText('Your teacher will see what you mark.').count(), 0, 'it is said until the first mark');
      // The learner is at the questions: the button is on the bar at the foot. One sentence later is another moment.
      await p.waitForFunction(() => /0:1[1-9]/.test(document.querySelector('.mp-now')?.textContent)); await p.locator('.gap-input').last().scrollIntoViewIfNeeded(); await p.locator('.sf').getByRole('button', { name: 'I didn’t catch that' }).click(); assert.equal(Object.keys((await saved()).m).length, 2);
      const used = (await saved('plays')).n; await plays(p, 'At the harbour', false);
      // Opened again before the answers are in: the marks are on the wave, and there is nothing to hear yet.
      await s.open('one'); await mp.waitFor(); assert.equal(await p.getByText('You marked 2 moments').count(), 0);
      await patch(p, `${c}/answers/one_${s.uid}`, { learnerUid: s.uid, itemId: 'heard', taskId: 'one', responses: { g0: 'x' }, checked: true, score: 1, total: 24, updatedAt: Date.now() }); await s.open('one');
      const mine = p.getByRole('group', { name: 'What you marked' }); await mine.getByText('You marked 2 moments').waitFor(); const words = mine.getByRole('button', { name: 'Words' }).first(); assert.equal(await words.isDisabled(), true, 'listen first');
      await mine.getByRole('button', { name: 'Play the part at 0:00' }).click(); await mine.getByRole('button', { name: 'Stop the part at 0:00' }).waitFor(); await words.click(); await mine.getByText('Where did you go on Sunday? We went to the harbour.').waitFor();
      await mine.getByRole('button', { name: 'Slower' }).first().click(); await p.waitForFunction(() => window.__sounds.some((x) => !x.paused && x.playbackRate === 0.85)); await axe(p, 'What a learner marked', out);
      // The part ends by itself and the recording is as it was. None of this was one of the plays.
      await mp.locator('.mp-row .mp-play[aria-label^="Play"]').waitFor(); await mine.getByRole('button', { name: 'Slower', pressed: false }).first().waitFor(); assert.equal((await saved('plays')).n, used); assert.equal(await at(mp), 0);
      await mine.getByRole('button', { name: 'Got it' }).first().click(); await mine.getByText('You marked 1 moment', { exact: true }).waitFor(); assert.equal(Object.keys((await saved()).m).length, 1); await mine.getByRole('button', { name: 'Got it' }).click(); await mine.waitFor({ state: 'detached' }); assert.equal(await saved(), null);
      // Not turned on, and in an exam: no such button.
      await lesson(p, demo, { plays: 2 }); await s.open('one'); await mp.locator('.mp-play').click(); await plays(p, 'At the harbour'); assert.equal(await press.count(), 0);
      await lesson(p, demo, { type: 'exam', plays: 2, caught: true }); await patch(p, `${c}/items/heard`, { exam: { minutes: null } }); await p.goto(`${BASE}/learn/heard?task=one`); const start = p.getByRole('button', { name: /^Start/ }); await start.or(mp).first().waitFor(); if (await start.count()) { await start.first().click(); const sure = p.getByRole('dialog').getByRole('button', { name: /^Start/ }); if (await sure.count()) await sure.click(); }
      await mp.waitFor(); await mp.locator('.mp-play').click(); await plays(p, 'At the harbour'); await p.waitForTimeout(800); assert.equal(await press.count(), 0, 'an exam'); assert.equal(await p.locator('.mp-catch-note').count(), 0);
      return s;
    },
    'The player: a question is linked to where its answer is, and the part is heard after checking': async (b) => {
      const s = await as(b, { width: 1200, height: 800 }, { plays: 1, seconds: 16 }), { p, demo } = s, c = `classes/${demo.classId}`, task = `${c}/items/heard/tasks/one`, read = (path) => p.evaluate((x) => JSON.parse(localStorage.mockfs)[x] ?? null, path);
      const t = await s.ctx.newPage(); t.setDefaultTimeout(60000); await t.goto(`${BASE}/trust`); await t.evaluate((uid) => sessionStorage.setItem('mockuid', uid), await t.evaluate((k) => JSON.parse(localStorage.mockfs)[k].teacherId, c)); await t.setViewportSize({ width: 1200, height: 800 });
      await t.goto(`${BASE}/class/${demo.classId}/lesson/heard?task=one`); await t.locator('.gap-chip').first().click();
      const fold = t.getByRole('button', { name: /^Where the answer is/ }); assert.match(await fold.innerText(), /Not linked/); await fold.click(); const list = t.getByRole('group', { name: 'Sentences in the script' });
      // One sentence, then the next one with it. The times say it too, and can be put right.
      await list.getByRole('button').nth(1).click(); const end = t.getByRole('textbox', { name: 'End' }), from = await t.getByRole('textbox', { name: 'Start' }).inputValue(); await list.getByRole('button').nth(2).click(); assert.equal(await list.locator('[aria-pressed=true]').count(), 2); assert.equal(await t.getByRole('textbox', { name: 'Start' }).inputValue(), from);
      await end.fill('0:11'); await end.press('Enter'); await t.getByRole('slider', { name: 'End' }).press('ArrowLeft'); await t.waitForFunction(() => [...document.querySelectorAll('.pt-times input')].at(-1)?.value === '0:10.5'); await axe(t, 'Where the answer is, in a question’s settings', out);
      await t.waitForFunction((k) => JSON.parse(localStorage.mockfs)[k]?.g0?.heard?.b === 10.5, `${task}/private/key`); assert.equal((await read(`${task}/private/key`)).g0.heard.media, s.made.one); assert.ok(!/heard":\{/.test(JSON.stringify((await read(task)).content)), 'nothing about it is in the learners’ task'); await t.close();
      // Before checking there is nothing to press.
      await s.open('one'); await row(p, 'At the harbour').waitFor(); assert.equal(await p.locator('.hear-part').count(), 0);
      await patch(p, `${c}/answers/one_${s.uid}`, { learnerUid: s.uid, itemId: 'heard', taskId: 'one', responses: { g0: 'y' }, checked: true, score: 0, total: 24, updatedAt: Date.now() }); await s.open('one');
      const mp = row(p, 'At the harbour'), hear = p.getByRole('button', { name: /^Hear the part, question 1, / }); await hear.click(); await p.getByRole('button', { name: /^Stop, question 1, / }).waitFor(); await p.waitForFunction(() => window.__on() === 1); await axe(p, 'The part with the answer, for a learner', out);
      // It stops at the end of the part, isn’t one of the plays, and the recording is where it was.
      await hear.waitFor(); await p.waitForFunction(() => window.__on() === 0); assert.equal(await mp.locator('.mp-plays').innerText(), '1 play left'); assert.equal(await read(`${c}/plays/one_${s.made.one}_${s.uid}`), null); assert.equal(await at(mp), 0);
      // The teacher took the recording out: nothing to press.
      await p.evaluate((k) => { const fs = JSON.parse(localStorage.mockfs); fs[k].content.content.shift(); localStorage.mockfs = JSON.stringify(fs); }, task); await s.open('one'); await p.getByText('Question 1:').waitFor(); assert.equal(await p.locator('.hear-part').count(), 0);
      return s;
    },
    'The player: a task uses only a part of a recording, and everything goes by the part': async (b) => {
      const s = await as(b, { width: 1200, height: 800 }, { plays: 2, seconds: 16 }), { p, demo } = s, c = `classes/${demo.classId}`, task = `${c}/items/heard/tasks/one`, read = (path) => p.evaluate((x) => JSON.parse(localStorage.mockfs)[x] ?? null, path);
      const t = await s.ctx.newPage(); t.setDefaultTimeout(60000); await t.goto(`${BASE}/trust`); await t.evaluate((uid) => sessionStorage.setItem('mockuid', uid), await t.evaluate((k) => JSON.parse(localStorage.mockfs)[k].teacherId, c)); await t.setViewportSize({ width: 1200, height: 800 });
      await t.goto(`${BASE}/class/${demo.classId}/lesson/heard?task=one`); await row(t, 'At the harbour').waitFor();
      await t.evaluate(() => { const e = document.querySelector('.ProseMirror:has([data-sound])').editor; e.commands.setNodeSelection(0); e.commands.focus(); });
      const fold = t.getByRole('button', { name: /^Part to play/ }); assert.match(await fold.innerText(), /All of the recording/); await fold.click(); await t.getByRole('group', { name: 'Sentences in the script' }).getByRole('button').nth(1).click();
      await t.waitForFunction((k) => JSON.parse(localStorage.mockfs)[k].content.content[0].attrs.part?.a === 4, task); await row(t, 'At the harbour').getByText('0:03', { exact: true }).waitFor(); await axe(t, 'A part of a recording, in its settings', out);
      const part = (await read(task)).content.content[0].attrs.part; assert.ok(part.b > 7 && part.b < 8.1, JSON.stringify(part)); await t.close();
      // The same recording twice, with another part: two things to play, each with its own plays.
      await p.evaluate((k) => { const fs = JSON.parse(localStorage.mockfs), x = fs[k].content.content; x.splice(1, 0, { type: 'media', attrs: { ...x[0].attrs, title: 'The weather', part: { a: 8, b: 11.8 } } }); localStorage.mockfs = JSON.stringify(fs); }, task);
      await s.open('one'); const first = row(p, 'At the harbour'), second = row(p, 'The weather'); assert.match(await first.innerText(), /0:03/); assert.equal(await first.locator('.mp-plays').innerText(), '2 plays left');
      await first.locator('.mp-play').click(); await plays(p, 'At the harbour'); await first.getByText('We went to the harbour.').waitFor(); assert.ok((await at(first)) <= 2, 'its time begins at 0:00');
      await first.getByRole('button', { name: 'Show the script' }).click(); assert.equal(await first.locator('.kl:not(.kl-one) .kl-line').count(), 1, 'only the lines of the part'); await axe(p, 'A part of a recording, for a learner', out);
      await plays(p, 'At the harbour', false); assert.equal(await first.locator('.mp-plays').innerText(), '1 play left'); assert.equal(await second.locator('.mp-plays').innerText(), '2 plays left'); assert.equal((await read(`${c}/plays/one_${s.made.one}~400-${Math.round(part.b * 100)}_${s.uid}`)).n, 1);
      await second.locator('.mp-play').click(); await plays(p, 'The weather'); await second.getByText('Was it cold there?').waitFor(); assert.equal(await p.evaluate(() => window.__on()), 1); assert.ok(await p.evaluate(() => window.__sounds.some((x) => !x.paused && x.currentTime >= 7.9)));
      // On paper: Listening 1 and Listening 2, and each script is the part’s.
      const paper = await p.evaluate(async ({ c, k }) => { const w = await import('/src/lib/worksheet.ts'), m = await import('/src/lib/sheetMedia.ts'), t = { ...JSON.parse(localStorage.mockfs)[k], id: 'one' }, items = [{ kind: 'task', task: w.flattenTask(t) }]; return { n: Object.values(w.mediaNumbers(items)).map((x) => x.label), s: Object.values(await m.sheetSounds(c, items)).map((x) => x.script.join(' ')).sort() }; }, { c: demo.classId, k: task });
      assert.deepEqual(paper, { n: ['Listening 1', 'Listening 2', 'Listening 3'], s: ['', 'Ana: Was it cold there?', 'Ben: We went to the harbour.'] });
      return s;
    },
    'The player: a word in the open script plays from there, with a press and with the keyboard': async (b) => {
      const s = await as(b, { width: 1200, height: 800 }, { seconds: 16 }), { p } = s; await s.open('one');
      const r = row(p, 'At the harbour'); await r.getByRole('button', { name: 'Show the script' }).click(); const k = r.locator('.kl:not(.kl-one)'), word = (t) => k.locator('.kl-w', { hasText: t });
      const now = () => p.evaluate(() => window.__sounds.find((x) => !x.paused)?.currentTime ?? -1);
      await word('harbour.').click(); await plays(p, 'At the harbour'); const a = await now(); assert.ok(a > 4.3 && a < 7, `from the word, not from its line: ${a}`);
      await word('Was').click(); await p.waitForFunction(() => { const t = window.__sounds.find((x) => !x.paused)?.currentTime; return t >= 7.9 && t < 10; });
      await r.getByRole('button', { name: /^Pause/ }).click(); await k.focus(); for (const x of ['ArrowRight', 'ArrowUp', 'ArrowRight']) await p.keyboard.press(x);
      assert.equal(await k.locator('.kl-w.at').innerText(), 'went'); await axe(p, 'A word chosen in the script', out); await p.keyboard.press('Enter'); await plays(p, 'At the harbour'); const c = await now(); assert.ok(c >= 4 && c < 6, String(c));
      return s;
    },
    'The player: what the class played again is a total without names, and never counted in an exam': async (b) => {
      const s = await as(b, { width: 1200, height: 800 }, { seconds: 16 }), { p, demo } = s, c = `classes/${demo.classId}`, id = `${c}/replays/one_${s.made.one}_0`, read = () => p.evaluate((k) => JSON.parse(localStorage.mockfs)[k] ?? null, id);
      await s.open('one'); const r = row(p, 'At the harbour'); await r.locator('.mp-play').click(); await plays(p, 'At the harbour'); await p.waitForFunction(() => window.__sounds.some((x) => !x.paused && x.currentTime > 7)); await r.getByRole('button', { name: 'Show the script' }).click(); await r.locator('.kl-w', { hasText: 'harbour.' }).click();
      await p.waitForFunction((k) => Object.keys(JSON.parse(localStorage.mockfs)[k]?.n ?? {}).length > 0, id); const kept = await read(); assert.equal(kept.all, 1); assert.ok(Object.values(kept.n).every((n) => n === 1) && kept.n[3] === 1, JSON.stringify(kept)); assert.ok(!JSON.stringify(kept).includes(s.uid)); assert.deepEqual(Object.keys(kept).sort(), ['all', 'itemId', 'media', 'n', 'now', 'taskId', 'v']);
      // The same words a third time, and after a reload: still one learner.
      await r.locator('.kl-w', { hasText: 'harbour.' }).click(); await p.waitForTimeout(6500); await s.open('one'); await row(p, 'At the harbour').locator('.mp-play').click(); await p.waitForTimeout(8500); const later = await read(); assert.equal(later.all, 1); assert.equal(later.n[3], 1);
      // The teacher: nothing about one learner on their own, then the totals.
      const t = await s.ctx.newPage(); t.setDefaultTimeout(60000); await t.goto(`${BASE}/trust`); await t.evaluate((uid) => sessionStorage.setItem('mockuid', uid), await t.evaluate((k) => JSON.parse(localStorage.mockfs)[k].teacherId, c)); await t.setViewportSize({ width: 1300, height: 800 });
      await patch(p, c, { liveAudio: 'teacher' }); await patch(p, `${c}/live/state`, { teaching: true, itemId: 'heard', taskId: 'one', teacherName: 'Arda', teacherUid: await t.evaluate((k) => JSON.parse(localStorage.mockfs)[k].teacherId, c), startedAt: { __ts: Date.now() - 60000 }, updatedAt: Date.now() });
      await t.goto(`${BASE}/class/${demo.classId}/lesson/heard?task=one`); await row(t, 'At the harbour').waitFor(); const box = t.getByRole('group', { name: 'Played again most' }); await t.waitForTimeout(1500); assert.equal(await box.count(), 0);
      await patch(p, id, { all: 12, n: { 2: 9, 3: 8, 4: 2 } }); await box.getByText('We went to the harbour.').waitFor(); await box.getByText('9 of 12').waitFor(); await axe(t, 'What the class played again', out);
      await box.getByRole('button', { name: /We went to the harbour/ }).click(); await plays(t, 'At the harbour'); assert.equal((await read()).all, 12, 'the teacher isn’t counted');
      return s;
    },
    'The player: what the class didn’t catch, with names only on the teacher’s own screen': async (b) => {
      const s = await as(b, { width: 1000, height: 800 }, { caught: true, seconds: 40 }), { p, demo } = s, c = `classes/${demo.classId}`; await patch(p, c, { liveAudio: 'teacher' });
      const teacherId = await p.evaluate((x) => JSON.parse(localStorage.mockfs)[x].teacherId, c), now = Date.now(); await patch(p, `${c}/live/state`, { teaching: true, itemId: 'heard', taskId: 'one', teacherName: 'Arda', teacherUid: teacherId, startedAt: { __ts: now - 60000 }, updatedAt: now });
      const t = await s.ctx.newPage(); t.setDefaultTimeout(90000); await t.setViewportSize({ width: 1300, height: 800 }); await t.goto(`${BASE}/trust`); await t.evaluate((uid) => sessionStorage.setItem('mockuid', uid), teacherId);
      const marked = (uid, m) => patch(p, `${c}/caught/one_${s.made.one}_${uid}`, { uid, itemId: 'heard', taskId: 'one', media: s.made.one, m });
      await patch(p, `${c}/presence/leo`, { name: 'Leo Marsh', learnerId: 'zz', itemId: 'heard', taskId: 'one', at: now }); await patch(p, `${c}/presence/ana`, { name: 'Ana Silva', learnerId: 'zy', itemId: 'heard', taskId: 'one', at: now });
      await marked('ana', { 70: now - 86400000 }); // from another day
      await s.open('one'); await t.goto(`${BASE}/class/${demo.classId}/lesson/heard?task=one`); const desk = row(t, 'At the harbour'), mine = row(p, 'At the harbour'), missed = t.getByRole('group', { name: 'What learners didn’t catch' }); await desk.waitFor(); await t.waitForTimeout(1500); assert.equal(await missed.count(), 0, 'nothing marked in this lesson yet');
      // Only the teacher’s device plays. A learner’s shows where it is, makes no sound, and has the button.
      const press = mine.getByRole('button', { name: 'I didn’t catch that' }); assert.equal(await press.count(), 0); await desk.locator('.mp-play').click(); await plays(t, 'At the harbour'); await p.bringToFront(); await press.waitFor(); await p.waitForFunction(() => /0:0[5-7]/.test(document.querySelector('.mp-now')?.textContent)); await press.click(); assert.equal(await mine.locator('.mp-dot').count(), 1); assert.equal(await p.evaluate(() => window.__on()), 0, 'a learner’s device made a sound');
      await marked('leo', { 65: Date.now() }); await t.bringToFront(); await missed.getByText('2 of 3').waitFor(); await missed.getByText('“Where did you go on Sunday? We went to the harbour.”').waitFor();
      // The names come at a press, and never where the class can see them. A learner’s page has nobody else’s marks.
      assert.equal(await missed.getByText('Leo Marsh').count(), 0); await missed.getByRole('button', { name: /2 of 3/ }).click(); await missed.getByText('Leo Marsh').waitFor(); assert.equal(await missed.getByText('Ana Silva').count(), 0); await axe(t, 'What learners didn’t catch, for the teacher', out);
      assert.equal(await p.getByText('didn’t catch this sentence').count(), 0); assert.equal(await p.getByText('Leo Marsh').count(), 0);
      await t.locator('body').press('f'); await t.waitForFunction(() => !!document.fullscreenElement); await missed.waitFor({ state: 'detached' }); assert.equal(await t.locator('.frame-body').getByText('Leo Marsh').count(), 0); await t.evaluate(() => document.exitFullscreen()); await missed.waitFor(); assert.equal(await missed.getByText('Leo Marsh').count(), 0, 'closed again after full screen');
      // One press plays that part again, and it stops by itself.
      if (await desk.locator('.mp-play[aria-label^="Pause"]').count()) await desk.locator('.mp-play').click(); await missed.getByRole('button', { name: 'Play this sentence again: Where did you go on Sunday? We went to the harbour.' }).click(); await plays(t, 'At the harbour'); assert.ok((await at(desk)) <= 2); await plays(t, 'At the harbour', false); const end = await at(desk); assert.ok(end >= 7 && end <= 8, `stopped at ${end}`);
      // The live answers in a window of their own: the page may be on the class’s screen, so the window has it.
      const [pop] = await Promise.all([s.ctx.waitForEvent('page'), t.getByRole('button', { name: /separate window/i }).first().click()]);
      { await missed.waitFor({ state: 'detached' }); await pop.getByRole('group', { name: 'What learners didn’t catch' }).getByText('2 of 3').waitFor(); await pop.close(); }
      await t.close(); return s;
    },
    'The player: marking is off until the teacher turns it on, and a new recording follows the last choice': async (b) => {
      const s = await as(b, { width: 1300, height: 800 }), { p, demo } = s, c = `classes/${demo.classId}`, t = await s.ctx.newPage(); t.setDefaultTimeout(60000); await t.setViewportSize({ width: 1300, height: 900 }); await t.goto(`${BASE}/trust`); await t.evaluate((uid) => sessionStorage.setItem('mockuid', uid), await p.evaluate((x) => JSON.parse(localStorage.mockfs)[x].teacherId, c));
      await t.goto(`${BASE}/class/${demo.classId}/lesson/heard?task=one`); const LABEL = 'Learners can mark what they didn’t catch', saved = () => t.evaluate((x) => { const out = []; const look = (n) => { if (n.attrs?.media) out.push(!!n.attrs.caught); n.content?.forEach(look); }; look(JSON.parse(localStorage.mockfs)[x].content); return out.join(); }, `${c}/items/heard/tasks/one`), keeps = async (v) => { for (let i = 0; i < 40 && (await saved()) !== v; i++) await t.waitForTimeout(250); assert.equal(await saved(), v); };
      const live = t.locator('[data-setting="listening"]').getByRole('checkbox'); await live.waitFor(); assert.equal(await live.isChecked(), false); await axe(t, 'Teach live, with the Listening setting', out); await live.check(); await keeps('true,true');
      const fresh = () => t.evaluate(async () => (await import('/src/editor/MediaNode.tsx')).newMedia().attrs.caught); assert.equal(await fresh(), true);
      // The same setting, in the recording’s own.
      await t.evaluate(() => { const e = document.querySelector('.ProseMirror:has([data-sound])').editor; let to = -1; e.state.doc.descendants((n, pos) => { if (n.type.name === 'media') to = pos; }); e.chain().focus().setNodeSelection(to).run(); });
      const own = t.getByRole('checkbox', { name: LABEL }).last(); await t.getByText('Number of plays', { exact: true }).waitFor(); assert.equal(await own.isChecked(), true); await own.uncheck(); await keeps('true,false'); assert.equal(await fresh(), false); await t.close();
      return s;
    },
  };
};
