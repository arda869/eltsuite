// Making something new with a slow database: one waiting screen from the press until the file is there, one press makes one
// file, a failure comes back to the page as it was, and leaving is safe. Used by test/smoke.mjs.
import assert from 'node:assert/strict';

export async function makingThings(s, base) {
  const p = s.p, screen = p.locator('.wait-cover:not([data-leaving])');
  const files = (kind) => p.evaluate((kind) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k, d]) => /^sharedDocs\/[^/]+$/.test(k) && !d.deletedAt && d.kind === kind).map(([, d]) => d.title), kind);
  const slow = (ms) => p.evaluate((ms) => sessionStorage.setItem('mockfs-lag', String(ms)), ms);
  const fail = () => p.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'transaction', path: '', count: 1, delay: 700, code: 'unavailable' }])));
  // Every way it looked, from the press on: the screen may come and go once, and no other loader shows meanwhile.
  const watch = () => p.evaluate(() => {
    const seen = window.__made = []; let last = '';
    const f = () => {
      if (window.__made !== seen) return;
      const w = document.querySelector('.wait-cover:not([data-leaving])'), other = [...document.querySelectorAll('.dp-msg, .loader')].find((e) => !e.closest('[data-leaving]') && getComputedStyle(e).visibility === 'visible' && e.getBoundingClientRect().height);
      const now = (w ? w.querySelector('b').textContent : '-') + (other ? ' and ' + other.className : '');
      if (now !== last) seen.push(last = now);
      requestAnimationFrame(f);
    };
    f();
  });
  // The watch looks once a frame: let the last frame be seen.
  const looks = () => p.evaluate(async () => { for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame); return window.__made; });
  const card = (name) => p.locator('.mk-cards').getByRole('button', { name });

  await p.goto(base + '/flashcards'); await card(/^Blank set/).waitFor(); await p.waitForTimeout(900);
  // Pressed twice, it is made once; the page behind can't be pressed.
  await slow(300); await watch(); await card(/^Blank set/).dblclick();
  await screen.getByText('Making your cards…').waitFor();
  assert.equal(await p.locator('[role=status]', { hasText: 'Making your cards…' }).count(), 1, 'said once for a screen reader');
  assert.ok(await p.evaluate(() => !!document.elementFromPoint(innerWidth / 2, 300)?.closest('.wait-cover')), 'the page behind can be pressed');
  await p.waitForURL(/\/doc\//); await screen.waitFor({ state: 'detached' }); await p.locator('.fl-row').first().waitFor();
  assert.deepEqual(await looks(), ['-', 'Making your cards…', '-']); assert.equal((await files('flash')).filter((t) => t.startsWith('Untitled flashcards')).length, 1);

  // A lesson, whose editor has more to fetch, and a game: the same one screen.
  await slow(0); await p.goto(base + '/lessons'); await card(/^Blank lesson/).waitFor(); await slow(300); await watch();
  await card(/^Blank lesson/).click(); await p.getByRole('menuitem', { name: /^Online/ }).click();
  await screen.getByText('Making your lesson…').waitFor(); await p.waitForURL(/\/doc\//); await screen.waitFor({ state: 'detached' }); await p.locator('input.task-title').waitFor();
  assert.deepEqual(await looks(), ['-', 'Making your lesson…', '-']);
  // Opening it again says so, with its own icon.
  await slow(0); await p.goto(base + '/lessons'); const row = p.locator('main, .af').getByText('Untitled lesson', { exact: true }).first(); await row.waitFor(); await slow(600);
  await row.dblclick(); await screen.getByText('Opening…').waitFor(); assert.equal(await screen.getAttribute('data-kind'), 'lesson'); await screen.waitFor({ state: 'detached' }); await p.locator('input.task-title').waitFor();

  // It couldn't be made: the page is as it was, the usual message, and it works the next time.
  await slow(0); await p.goto(base + '/minigames'); const game = p.locator('.mk-card').first(); await game.waitFor(); await p.waitForTimeout(900); await fail();
  await game.focus(); await p.keyboard.press('Enter'); await screen.getByText('Making your minigame…').waitFor();
  const told = p.getByRole('alertdialog'); await told.waitFor(); assert.match(await told.innerText(), /We couldn’t make the minigame\.\s+Check your connection and try again\./);
  assert.equal(await screen.count(), 0); assert.match(p.url(), /\/minigames$/); assert.deepEqual(await files('minigame'), []);
  await told.getByRole('button', { name: 'Got it' }).click(); assert.ok(await game.evaluate((e) => e === document.activeElement), 'and the keyboard is where it was');
  // Left with Escape while it is made: the page stays, and it says where the file is when it is ready.
  await slow(900); await p.keyboard.press('Enter'); await screen.waitFor(); await p.keyboard.press('Escape'); await screen.waitFor({ state: 'detached' });
  const ready = p.locator('.undo-toast'); await ready.getByText('Your minigame is in My Files.').waitFor(); assert.match(p.url(), /\/minigames$/); assert.equal((await files('minigame')).length, 1);
  await slow(0); await ready.getByRole('button', { name: 'Open it' }).click(); await p.waitForURL(/\/doc\//);

  // With no connection the lesson can still be used: what waits to be saved is said, and nothing covers the page.
  await p.goto(`${base}/class/${s.demo.classId}/lesson/${s.demo.itemId}`); await p.locator('.task-frame .task-title').first().waitFor(); await s.ctx.setOffline(true);
  await p.locator('.task-frame .task-title').first().click(); await p.keyboard.type('Written offline'); await p.getByText('No connection').waitFor();
  assert.ok(await p.evaluate(() => { const e = document.querySelector('.task-frame .task-title'), r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), 'with no connection the lesson is covered');
  await s.ctx.setOffline(false); await p.getByText('No connection').waitFor({ state: 'detached' });
  // A new lesson in a class: the same screen, over its window; a failure keeps the window and its words.
  await p.evaluate(async (c) => { const { collection, getDocs, deleteDoc } = await import('/test/mock/firestore.ts'); for (const kind of ['items', 'topics']) for (const d of (await getDocs(collection({}, 'classes', c, kind))).docs) await deleteDoc(d.ref); }, s.demo.classId);
  await p.goto(`${base}/class/${s.demo.classId}`); await p.getByRole('button', { name: 'Make a lesson', exact: true }).click(); await p.getByRole('menuitem', { name: 'Online lesson', exact: true }).click();
  await p.getByRole('dialog', { name: 'Online lesson', exact: true }).getByLabel('Name', { exact: true }).fill('Slow lesson'); await slow(500); await watch(); await p.keyboard.press('Enter');
  await screen.getByText('Making your lesson…').waitFor(); await p.waitForURL(/\/lesson\//); await screen.waitFor({ state: 'detached' });
  assert.deepEqual(await looks(), ['-', 'Making your lesson…', '-']);
  // With less motion nothing moves, and on a phone in the dark it is whole.
  await slow(0); await p.emulateMedia({ reducedMotion: 'reduce' }); await p.setViewportSize({ width: 390, height: 844 }); await p.goto(base + '/minigames'); await p.getByRole('button', { name: 'Make', exact: true }).click(); await p.locator('.mks-first').waitFor(); await slow(900);
  await p.locator('.mks-first').click(); await screen.waitFor();
  const still = await screen.evaluate((e) => ({ moves: e.getAnimations({ subtree: true }).length, wide: document.documentElement.scrollWidth > innerWidth, in: [...e.querySelectorAll('.waiting-ic, b')].every((x) => { const r = x.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 60; }) }));
  assert.deepEqual(still, { moves: 0, wide: false, in: true });
  await slow(0); await p.waitForURL(/\/doc\//);
}
