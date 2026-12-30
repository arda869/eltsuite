// “Make a listening” and “Make a song” from every place that opens them, and what happens when something goes wrong.
import assert from 'node:assert/strict';
import { choose, line, lineSettings, listening, main, maker, ownLyrics, ownScript, plays } from './makers.mjs';

const TALK = 'Mia: Good evening. Is breakfast at seven?\nReception: Yes, from seven to ten.\nMia: And the wifi password?\nReception: It’s on the card next to your bed.';
const calls = (p) => p.evaluate(() => Number(localStorage.getItem('mockVoiceCallCount') || 0));
const db = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('mockfs')));
const recordings = async (p) => Object.entries(await db(p)).filter(([k, v]) => /^users\/teacher1\/archive\/[^/]+$/.test(k) && v.kind === 'audio').map(([k, v]) => ({ id: k.split('/').pop(), ...v }));
const kept = (p, title) => p.getByText(`“${title}” is saved.`, { exact: false }).first().waitFor();
const added = (p) => p.getByRole('region', { name: 'Uploads and downloads' }).getByText('1 file added', { exact: true }).waitFor({ timeout: 90000 });
const set = (p, k, v) => p.evaluate(([k, v]) => (v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v)), [k, v]);
const fits = async (d, what) => assert(await d.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth + 1), what + ' is wider than the screen');

export const makeSoundJourneys = (session, BASE, axe) => {
  const shot = async (p, n) => { if (process.env.SHOT_DIR) await p.screenshot({ path: `${process.env.SHOT_DIR}/${n}.png` }); };
  /** The lesson, with the cursor between two paragraphs, and the window opened from Sound or video. */
  const fromLesson = async (s, name) => {
    const { p, demo } = s;
    await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
    const text = p.locator('.task-editor .editor-host .ProseMirror').first();
    await text.waitFor(); await p.waitForTimeout(1500); // the page has settled, so nothing takes the cursor away
    await text.click(); await p.keyboard.press('ControlOrMeta+End'); await p.keyboard.press('Enter');
    await p.keyboard.type('Before you listen'); await p.keyboard.press('Enter'); await p.keyboard.type('After you listen'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('End');
    await text.getByText('Before you listen', { exact: true }).waitFor();
    await openFromMenu(p, name);
    const d = maker(p, name); await d.waitFor({ timeout: 60000 });
    return d;
  };
  const openFromMenu = async (p, name) => {
    await p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'Insert', exact: true }).click();
    await p.getByRole('menuitem', { name: 'Sound or video…', exact: true }).click();
    await p.getByRole('dialog', { name: 'Add a recording or video' }).locator('.wn-ri', { hasText: name }).click();
  };
  const order = async (s) => {
    const all = Object.entries(await db(s.p)).filter(([k, v]) => k.startsWith(`classes/${s.demo.classId}/items/${s.demo.itemId}/tasks/`) && v.content?.content);
    for (const [, t] of all) { const n = t.content.content, at = n.findIndex((x) => JSON.stringify(x).includes('Before you listen')); if (at >= 0) return n.slice(at).map((x) => (x.type === 'media' ? x.attrs : x.content?.map((c) => c.text).join('') ?? '')).filter(Boolean); }
    return [];
  };
  /** Adds it to the lesson, and its last step before the sound itself waits `delay`, then is refused if there is a `code`. */
  const addSlowly = async (s, d, fault) => {
    await s.p.evaluate((fault) => { const t = setInterval(() => { const at = Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k, v]) => k.includes('/media/') && v.coming)?.[0]; if (!at) return; clearInterval(t); sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'set', path: at.replace('/media/', '/mediaScripts/'), count: 1, ...fault }])); }, 20); }, fault);
    await main(d, 'Add to the task').click(); await d.waitFor({ state: 'detached' });
    for (let n = 0; n < 40 && !(await order(s)).some((x) => x.media); n++) await s.p.waitForTimeout(250);
  };
  /** Another tab of the same browser, signed in as the teacher. */
  const teacherTab = async (ctx) => { const t = await ctx.newPage(); await t.goto(`${BASE}/dev.html?as=teacher`); await t.evaluate(() => sessionStorage.setItem('mockuid', 'teacher1')); return t; };
  return {
    'Make a listening: from a lesson, with one line that fails, to the place the cursor was': async (b) => {
      const s = await session(b), { p } = s, d = await fromLesson(s, 'Make a listening');
      await p.waitForFunction(() => /·/.test([...document.querySelectorAll('.mks .mks-f')].find((x) => /Which learners/.test(x.textContent))?.textContent ?? ''), null, { timeout: 30000 });
      assert.equal(await main(d, 'Write the script').isEnabled(), false, 'there is nothing to write about yet');
      await d.getByRole('textbox', { name: 'Topic', exact: true }).fill('A guest asks reception about breakfast.');
      await axe(p, 'Make a listening: topic');
      await main(d, 'Write the script').click(); await line(d, 12).waitFor({ timeout: 60000 });
      assert.equal(await d.getByRole('textbox', { name: 'Title', exact: true }).inputValue(), 'Moving the meeting'); await lineSettings(d, 1).filter({ hasText: 'Alex' }).waitFor();
      assert.equal(await calls(p), 0, 'nobody speaks before Make the voices is pressed');
      // Their own words in place of the draft: the draft can be put back.
      await d.getByRole('button', { name: 'Topic, done', exact: true }).click(); await ownScript(d, TALK);
      await main(d, 'Restore the old words').click(); await line(d, 12).waitFor(); await main(d, 'Restore the old words').click(); await line(d, 12).waitFor({ state: 'detached' });
      await d.getByRole('textbox', { name: 'Title', exact: true }).fill('At the hotel');
      await axe(p, 'Make a listening: words');
      // The third line fails. It is named, it says no credit went, and only it is made again.
      await set(p, 'mockVoiceFailOn', 'And the wifi password?');
      await main(d, 'Make the voices').dblclick(); // two quick presses are one run
      const bad = d.getByRole('alert').filter({ hasText: 'Line 3:' }); await bad.waitFor({ timeout: 60000 }); assert.match(await bad.innerText(), /No credit was used\./);
      await main(d, 'Make 1 voice').waitFor(); assert.equal(await calls(p), 4, 'each line was asked for once');
      await axe(p, 'Make a listening: a line that failed');
      await set(p, 'mockVoiceFailOn', null); await bad.getByRole('button', { name: 'Make this line again', exact: true }).click(); await main(d, 'Listen to it').waitFor(); assert.equal(await calls(p), 5);
      await main(d, 'Listen to it').click(); await listening(d); await plays(p, d); await axe(p, 'Make a listening: listen');
      // Kept in My Files first, then added: it is one file.
      await main(d, 'Save to My Files').click(); await main(d, 'In My Files').waitFor();
      await main(d, 'Add to the task').click(); await d.waitFor({ state: 'detached', timeout: 60000 });
      await p.waitForFunction(() => document.querySelector('.task-editor .mp, .task-editor .media-node, .task-editor [data-type=media]'), null, { timeout: 30000 }).catch(() => {});
      let now = []; for (let n = 0; n < 40 && !now.some((x) => x.media); n++) { await p.waitForTimeout(500); now = await order(s); }
      assert.deepEqual(now.map((x) => x.title ?? x).slice(0, 3), ['Before you listen', 'At the hotel', 'After you listen'], 'it goes in where the cursor was');
      await added(p); const files = (await recordings(p)).filter((x) => x.name === 'At the hotel'); assert.equal(files.length, 1);
      const saved = Object.entries(await db(p)).find(([k]) => k.endsWith('/media/' + files[0].home.mediaId))[1];
      assert.equal(saved.way, 'natural'); assert.equal(Object.entries(await db(p)).find(([k]) => k.endsWith('/mediaScripts/' + files[0].home.mediaId))[1].script.length, 4); assert.equal(JSON.parse(saved.project).project.tracks.filter((t) => t.kind === 'voice').length, 2, 'each person has a track');
      // It is done with: nothing to carry on.
      await openFromMenu(p, 'Make a listening'); await maker(p, 'Make a listening').waitFor(); await p.waitForTimeout(500); assert.equal(await p.getByRole('button', { name: /^Carry on with/ }).count(), 0);
      return s;
    },
    'Make a listening and Make a song are never there for learners': async (b) => {
      const s = await session(b, { as: 'Mia' }), { p, demo } = s;
      for (const at of [`/learn/${demo.itemId}`, `/class/${demo.classId}/lesson/${demo.itemId}`, '/media', '/media/recording/new?start=speech', '/media/recording/new?start=song']) {
        await p.goto(BASE + at); await p.waitForTimeout(3000);
        assert.equal(await p.getByText(/^Make a (listening|song)/).count(), 0, at + ' shows it to a learner'); assert.equal(await p.locator('.mks').count(), 0, at);
      }
      return s;
    },
    'Make a listening: it is in the lesson at once, and goes up when it can': async (b) => {
      const s = await session(b), { p } = s, d = await fromLesson(s, 'Make a listening');
      await ownScript(d, TALK); await d.getByRole('textbox', { name: 'Title', exact: true }).fill('At the hotel'); await main(d, 'Make the voices').click(); await listening(d);
      await p.evaluate(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }));
      await main(d, 'Add to the task').click(); await d.waitFor({ state: 'detached', timeout: 5000 });
      await shot(p, 'in-the-lesson-at-once'); const player = p.locator('.task-editor .mp', { hasText: 'At the hotel' }); await player.evaluate((el) => el.scrollIntoView({ block: 'center' })); await player.locator('.mp-play').click(); await player.locator('.mp-play[aria-label*="Pause"]').waitFor(); await player.locator('.mp-play').click(); // it plays from here
      const panel = p.getByRole('region', { name: 'Uploads and downloads' }); await panel.getByText('You’re offline. Try again when you’re back.', { exact: true }).waitFor(); assert.equal((await recordings(p)).filter((x) => x.name === 'At the hotel').length, 0); await axe(p, 'Make a listening: it couldn’t go up');
      await p.evaluate(() => { delete navigator.onLine; window.dispatchEvent(new Event('online')); }); await panel.getByRole('button', { name: 'Try At the hotel again', exact: true }).click(); await added(p);
      assert.equal((await recordings(p)).filter((x) => x.name === 'At the hotel').length, 1); assert.equal(await calls(p), 4);
      await p.reload(); await p.locator('.task-editor .mp', { hasText: 'At the hotel' }).locator('.mp-play').click(); await p.locator('.task-editor .mp-play[aria-label*="Pause"]').waitFor({ timeout: 30000 }); // and after a reload from what went up
      await openFromMenu(p, 'Make a listening'); await maker(p, 'Make a listening').waitFor(); await p.waitForTimeout(500); assert.equal(await p.getByRole('button', { name: /^Carry on with/ }).count(), 0);
      return s;
    },
    'Make a listening: while it goes up everyone reads that it is coming, and if it doesn’t arrive it is tried again': async (b) => {
      const s = await session(b), { p, demo } = s, d = await fromLesson(s, 'Make a listening'), at = `${BASE}/class/${demo.classId}/lesson/${demo.itemId}`, ctx = p.context();
      await ownScript(d, TALK); await d.getByRole('textbox', { name: 'Title', exact: true }).fill('At the hotel'); await main(d, 'Make the voices').click(); await listening(d);
      await addSlowly(s, d, { delay: 25000, code: 'unavailable' });
      const teacher = await teacherTab(ctx), mia = await ctx.newPage();
      await teacher.goto(at); await teacher.getByText('This sound is on its way…', { exact: true }).waitFor(); await shot(teacher, 'coming-teacher');
      assert.equal(await teacher.getByText(/no longer in this class/).count(), 0); await axe(teacher, 'A lesson with a sound on its way');
      await mia.goto(`${BASE}/dev.html?as=Mia`); await mia.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid'))); await mia.goto(`${BASE}/learn/${demo.itemId}`);
      const learner = mia.getByText(/^(The sound is coming…|This sound isn’t ready yet\. Ask your teacher\.)$/); await learner.waitFor({ timeout: 30000 }); await shot(mia, 'coming-learner'); assert.equal(await mia.getByText(/no longer in this class/).count(), 0);
      // It didn't arrive: said in the lesson, to the teacher with a way on.
      const mine = p.locator('.task-editor .mp', { hasText: 'The upload didn’t finish. Only you can hear the sound for now.' }); await mine.waitFor({ timeout: 60000 }); await mine.evaluate((el) => el.scrollIntoView({ block: 'center' })); await shot(p, 'coming-mine'); await axe(p, 'A sound that didn’t go up');
      await teacher.getByText(/^“At the hotel” didn’t arrive\. Check your connection and try again\./).waitFor(); await teacher.getByRole('button', { name: 'Try again', exact: true }).waitFor(); await mia.getByText('This sound isn’t ready yet. Ask your teacher.', { exact: true }).waitFor();
      await mine.getByRole('button', { name: 'Try again', exact: true }).click(); await added(p); await mine.waitFor({ state: 'detached' });
      // It arrives for everyone without a reload.
      await teacher.locator('.task-editor .mp-play').waitFor(); await mia.locator('.mp-play').first().waitFor(); await teacher.locator('.task-editor .mp').getByRole('button', { name: 'Show the script' }).click(); await teacher.locator('.task-editor .mp', { hasText: 'Reception' }).waitFor();
      assert.equal((await recordings(p)).filter((x) => x.name === 'At the hotel').length, 1); assert.equal(await calls(p), 4); assert(!Object.values(await db(p)).some((v) => v.coming), 'the mark goes');
      // A mark nobody can finish, from another device: the teacher is told what to do.
      const [k, v] = Object.entries(await db(p)).find(([k, v]) => k.includes('/media/') && v.title === 'At the hotel' && v.parts); await p.evaluate(([k, v]) => { const all = JSON.parse(localStorage.getItem('mockfs')); all[k] = { kind: 'audio', title: v.title, size: 0, public: true, coming: Date.now() - 11 * 60000 }; localStorage.setItem('mockfs', JSON.stringify(all)); }, [k, v]);
      await teacher.reload(); await teacher.getByRole('button', { name: 'Try again', exact: true }).click(); await teacher.getByText('“At the hotel” didn’t arrive. To upload the sound, open ELT Suite in the browser where you made it. Or make the sound again.', { exact: true }).waitFor();
      const other = s.errors.filter((e) => !/A recording did not go up/.test(e)); assert.deepEqual(other, []); s.errors.length = 0; // the refusal this journey asked for
      return s;
    },
    'Make a listening: the tab is closed while it goes up, and it goes up the next time, once': async (b) => {
      const s = await session(b), { p, demo } = s, d = await fromLesson(s, 'Make a listening'), ctx = p.context();
      await ownScript(d, TALK); await d.getByRole('textbox', { name: 'Title', exact: true }).fill('At the hotel'); await main(d, 'Make the voices').click(); await listening(d);
      const held = () => p.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
      await addSlowly(s, d, { delay: 600000 });
      await p.waitForFunction(() => new Promise((ok) => { const r = indexedDB.open('elt-drafts'); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').getAllKeys(); q.onsuccess = () => { r.result.close(); ok(q.result.some((k) => String(k).startsWith('draft|teacher1|going|'))); }; }; }));
      await p.waitForTimeout(1500); assert.equal(await held(), true, 'the browser asks before the tab closes');
      assert.equal((await recordings(p)).filter((x) => x.name === 'At the hotel').length, 0);
      const next = await teacherTab(ctx); await p.close(); s.p = next;
      await next.goto(`${BASE}/media`); await added(next);
      assert.equal((await recordings(next)).filter((x) => x.name === 'At the hotel').length, 1); assert.equal(await calls(next), 4, 'nothing is paid for twice');
      const file = (await recordings(next)).find((x) => x.name === 'At the hotel'), sound = Object.entries(await db(next)).find(([k]) => k.endsWith('/media/' + file.home.mediaId))[1];
      assert.equal(sound.way, 'natural'); assert.equal(JSON.parse(sound.project).project.tracks.filter((t) => t.kind === 'voice').length, 2, 'each person still has a track');
      await next.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`); await next.locator('.task-editor .mp', { hasText: 'At the hotel' }).locator('.mp-play').click(); await next.locator('.task-editor .mp-play[aria-label*="Pause"]').waitFor({ timeout: 30000 });
      // It is done with: nothing goes up again, and there is nothing to carry on.
      await next.goto(`${BASE}/media`); await next.waitForTimeout(4500); assert.equal(await next.getByRole('region', { name: 'Uploads and downloads' }).count(), 0);
      await next.getByRole('button', { name: /^Make a listening/ }).click(); await maker(next, 'Make a listening').waitFor(); await next.waitForTimeout(500); assert.equal(await next.getByRole('button', { name: /^Carry on with/ }).count(), 0);
      return s;
    },
    'Make a listening: another way of speaking warns first, and one press goes back': async (b) => {
      const s = await session(b), { p } = s;
      await p.goto(`${BASE}/media`); await p.getByRole('button', { name: /^Make a listening/ }).click(); const d = maker(p, 'Make a listening'); await d.waitFor({ timeout: 60000 });
      await ownScript(d, TALK); await main(d, 'Make the voices').click(); await listening(d); assert.equal(await calls(p), 4);
      await d.getByRole('button', { name: 'Words, done', exact: true }).click();
      // One changed line: only it needs a voice.
      const first = await line(d, 1).inputValue(); await line(d, 1).fill('Good evening. Is lunch at one?'); await main(d, 'Make 1 voice').waitFor(); await line(d, 1).fill(first); await main(d, 'Listen to it').waitFor();
      await main(d, 'All settings').click(); await d.getByRole('radio', { name: 'Careful', exact: true }).click();
      const warning = d.getByRole('alert').filter({ hasText: 'This change needs 4 new voices.' }); await warning.waitFor(); assert.match(await warning.innerText(), /The cost is 4 credits\./);
      await axe(p, 'Make a listening: another way of speaking'); await main(d, 'Go back to Natural').click(); await main(d, 'Listen to it').waitFor();
      // One person’s voice: only their lines.
      await d.getByRole('button', { name: 'Change Mia', exact: true }).click(); await d.getByRole('button', { name: 'Mia: voice', exact: true }).click(); await p.locator('.sel-list:visible').getByRole('option').last().click();
      await d.getByRole('alert').filter({ hasText: 'This change needs 2 new voices.' }).waitFor(); await main(d, 'Go back to the voices you had').click(); await main(d, 'Listen to it').waitFor();
      assert.equal(await calls(p), 4, 'changing your mind costs nothing');
      // A tablet folds the settings into the row, and they open over the window.
      await p.setViewportSize({ width: 820, height: 1100 }); await fits(d, 'Words on a tablet');
      // Escape at once, before the settings have focus, closes the settings and never the window behind.
      const quick = await d.getByRole('button', { name: 'Voices and settings', exact: true }).evaluate(async (b) => {
        b.focus(); b.click(); for (let i = 0; i < 5; i++) await Promise.resolve();
        const open = !!document.querySelector('.mks-sheet'), here = document.activeElement === b;
        b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        return { open, here };
      });
      assert.deepEqual(quick, { open: true, here: true }); await p.getByRole('dialog', { name: 'Voices and settings', exact: true }).waitFor({ state: 'detached' }); await d.waitFor();
      await d.getByRole('button', { name: 'Voices and settings', exact: true }).click(); await p.getByRole('dialog', { name: 'Voices and settings', exact: true }).getByRole('radio', { name: 'Natural', exact: true }).waitFor(); await p.keyboard.press('Escape'); await p.setViewportSize({ width: 1300, height: 900 });
      await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await axe(p, 'Make a listening: words in the dark'); await p.evaluate(() => { delete document.documentElement.dataset.theme; });
      // Fast and messy is heard before it is saved.
      await d.getByRole('radio', { name: 'Fast and messy', exact: true }).click(); await main(d, 'Make the voices').click(); await listening(d); assert.equal(await calls(p), 8);
      assert.equal(await main(d, 'Save to My Files').count(), 0); await main(d, 'Listen to it').click(); await main(d, 'Save to My Files').waitFor();
      return s;
    },
    'Make a listening: Escape while it works, closing it and a closed tab lose nothing': async (b) => {
      const s = await session(b), { p } = s;
      await p.goto(`${BASE}/media`); await p.getByRole('button', { name: /^Make a listening/ }).click(); let d = maker(p, 'Make a listening'); await d.waitFor({ timeout: 60000 });
      await ownScript(d, TALK); await d.getByRole('textbox', { name: 'Title', exact: true }).fill('At the hotel');
      await set(p, 'mockVoiceDelayMs', '1200'); await main(d, 'Make the voices').click(); await main(d, 'Stop after this line').waitFor(); await p.keyboard.press('Escape'); await d.waitFor({ state: 'hidden' });
      const dock = p.getByRole('region', { name: 'AI activity', exact: true }); await dock.getByText('Your listening', { exact: true }).waitFor(); await axe(p, 'Make a listening: in the corner');
      // Another page is opened while the voices are made.
      await p.getByRole('button', { name: 'Hide ways to start' }).click();
      await dock.getByRole('button', { name: /Review result/ }).click({ timeout: 60000 }); await listening(d); assert.equal(await calls(p), 4);
      await p.keyboard.press('Escape'); await d.waitFor({ state: 'detached' }); await kept(p, 'At the hotel');
      await p.reload(); await p.getByRole('button', { name: 'Show ways to start' }).click(); await p.getByRole('button', { name: /^Make a listening/ }).click(); d = maker(p, 'Make a listening');
      await d.getByRole('button', { name: /^Carry on with “At the hotel”/ }).click(); await listening(d); await plays(p, d); assert.equal(await calls(p), 4, 'the voices that were paid for came back');
      // Stopped part of the way: what is ready is kept, and the button asks only for the rest.
      await d.getByRole('button', { name: 'Words, done', exact: true }).click(); await d.getByRole('radio', { name: 'Careful', exact: true }).click(); await main(d, 'Make the voices').click(); await main(d, 'Stop after this line').click();
      await main(d, 'Make 3 voices').waitFor({ timeout: 15000 }); assert.equal(await calls(p), 5); await set(p, 'mockVoiceDelayMs', null);
      await main(d, 'Close').click(); await d.waitFor({ state: 'detached' }); await p.reload(); await p.getByRole('button', { name: /^Make a listening/ }).click();
      await d.getByRole('button', { name: /^Carry on with “At the hotel”/ }).click(); await main(d, 'Make 3 voices').waitFor();
      // Not wanted any more.
      await main(d, 'Close').click(); await d.waitFor({ state: 'detached' }); await p.getByRole('button', { name: /^Make a listening/ }).click(); await d.getByRole('button', { name: 'Delete “At the hotel”', exact: true }).click(); await p.getByRole('button', { name: 'Delete', exact: true }).click();
      await d.getByRole('button', { name: /^Carry on with/ }).waitFor({ state: 'detached' });
      return s;
    },
    'Make a listening: from Media Editor to My Files, and open in Media Editor with its tracks': async (b) => {
      const s = await session(b), { p } = s;
      await p.goto(`${BASE}/media/recording/new?start=speech`); await p.waitForURL('**/media'); const d = maker(p, 'Make a listening'); await d.waitFor({ timeout: 60000 }); // the older address
      await ownScript(d, TALK); await d.getByRole('textbox', { name: 'Title', exact: true }).fill('At the hotel'); await main(d, 'Make the voices').click(); await listening(d);
      await main(d, 'Save to My Files').click(); await d.waitFor({ state: 'detached' }); await added(p);
      assert.equal((await recordings(p)).filter((x) => x.name === 'At the hotel').length, 1); assert.equal(await calls(p), 4);
      await p.getByRole('button', { name: /^Make a listening/ }).click(); await d.waitFor(); await ownScript(d, TALK); await d.getByRole('textbox', { name: 'Title', exact: true }).fill('At reception'); await main(d, 'Make the voices').click(); await listening(d);
      await main(d, 'Open in Media Editor').click(); await d.waitFor({ state: 'detached' }); await p.waitForURL('**/media/recording/**'); await p.locator('.sx-tname', { hasText: 'Mia' }).waitFor({ timeout: 60000 }); await p.locator('.sx-tname', { hasText: 'Reception' }).waitFor();
      assert.equal(await p.locator('.sx-line').count(), 4); assert.equal(await p.getByLabel('Name', { exact: true }).inputValue(), 'At reception');
      return s;
    },
    'Make a song: from a lesson, words read first, sing-along kept': async (b) => {
      const s = await session(b), { p } = s, d = await fromLesson(s, 'Make a song');
      await d.getByRole('button', { name: 'Daily routines', exact: true }).click(); await choose(p, d, 'Music style', 'Folk'); await axe(p, 'Make a song: topic');
      await main(d, 'Write the lyrics').click(); const words = d.getByRole('textbox', { name: 'Lyrics', exact: true }); await words.waitFor({ timeout: 60000 });
      assert.equal(await d.getByRole('textbox', { name: 'Title', exact: true }).inputValue(), 'Here we go'); await words.fill('Every morning, here we go.\nTime to learn and time to grow.'); await axe(p, 'Make a song: words');
      await main(d, 'Make the song').click(); await d.locator('.mp-play').waitFor({ timeout: 60000 }); await d.locator('button:not(:disabled)', { hasText: 'Add to the task' }).waitFor({ timeout: 60000 }); await axe(p, 'Make a song: listen');
      const asked = await p.evaluate(() => JSON.parse(localStorage.getItem('mockSongLastRequest'))); assert.equal(asked.approved, true); assert.match(asked.brief.lyrics, /time to grow\.$/);
      await main(d, 'Add to the task').click(); await d.waitFor({ state: 'detached', timeout: 60000 });
      let now = []; for (let n = 0; n < 40 && !now.some((x) => x.media); n++) { await p.waitForTimeout(500); now = await order(s); }
      assert.deepEqual(now.map((x) => x.title ?? x).slice(0, 3), ['Before you listen', 'Here we go', 'After you listen']);
      await added(p); assert(Object.values(await db(p)).some((v) => v.stems?.vocals && v.title === 'Here we go'), 'the singing and the music are kept apart');
      return s;
    },
    'Make a listening and a song on a phone': async (b) => {
      const s = await session(b), { p } = s;
      await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${BASE}/media`);
      // Media Editor starts with Record on a phone: the other ways are in Make, over the list of recordings.
      const make = async (name) => { await p.getByRole('button', { name: 'Make', exact: true }).click(); await p.getByRole('dialog').getByRole('button', { name }).click(); };
      await p.getByRole('button', { name: 'See all', exact: true }).click(); await make(/^Make a listening/); const d = maker(p, 'Make a listening'); await d.waitFor({ timeout: 60000 }); await fits(d, 'Topic');
      const sheet = (name) => p.getByRole('dialog', { name, exact: true });
      await d.getByRole('button', { name: 'Natural · 12 lines', exact: true }).click(); await sheet('Settings').getByRole('radio', { name: 'Careful', exact: true }).click(); await axe(p, 'Make a listening: settings on a phone'); await main(sheet('Settings'), 'Done').click(); await d.getByRole('button', { name: 'Careful · 12 lines', exact: true }).waitFor();
      await ownScript(d, TALK); await fits(d, 'Words'); await lineSettings(d, 2).click(); await choose(p, sheet('This line'), 'How to say it', 'Whisper'); await main(sheet('This line'), 'Done').click();
      await d.getByRole('button', { name: 'Voices and settings', exact: true }).click(); await sheet('Voices and settings').getByText('Reception', { exact: true }).waitFor(); await p.keyboard.press('Escape'); await sheet('Voices and settings').waitFor({ state: 'detached' });
      await d.waitFor(); // Escape closed only the sheet
      await main(d, 'Make the voices').click(); await d.locator('.mp-play').waitFor({ timeout: 60000 }); await fits(d, 'Listen'); assert.match((await p.evaluate(() => JSON.parse(localStorage.getItem('mockSpeechRequest')))).way, /careful/);
      await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await axe(p, 'Make a listening on a phone in the dark'); await main(d, 'Save to My Files').click(); await d.waitFor({ state: 'detached' }); await added(p);
      await make(/^Make a song/); const e = maker(p, 'Make a song'); await e.waitFor(); await ownLyrics(e, 'Hello, hello, sing with me.'); await fits(e, 'Lyrics'); await main(e, 'Make the song').click(); await e.locator('.mp-play').waitFor({ timeout: 60000 }); await fits(e, 'The song'); await axe(p, 'Make a song on a phone in the dark');
      await e.locator('button:not(:disabled)', { hasText: 'Save to My Files' }).click({ timeout: 60000 }); await e.waitFor({ state: 'detached' }); await added(p); assert.equal((await recordings(p)).filter((x) => /Hello, hello/.test(x.name) && !/·/.test(x.name)).length, 1);
      return s;
    },
  };
};
