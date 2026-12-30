// Pages open quickly on a phone because what they last knew is remembered. Only that: once a page is left, nothing of it goes
// on. Not a listener, a sound, a microphone or somebody shown as here. And whoever signs in next sees nothing of it.
// Firebase is simulated.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
const port = process.env.LEAVES_PORT || '5212', base = `http://localhost:${port}`;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 240; i++) { if (await fetch(base).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true, permissions: ['microphone'] }), p = await ctx.newPage(); p.setDefaultTimeout(90000);
  await p.addInitScript(() => {
    window.mics = []; window.players = new Set();
    const md = navigator.mediaDevices, get = md?.getUserMedia.bind(md);
    if (get) md.getUserMedia = async (c) => { const s = await get(c); window.mics.push(...s.getTracks()); return s; };
    const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function (...a) { window.players.add(this); return play.apply(this, a); };
  });
  await p.goto(base + '/?seed&colleagues', { timeout: 180000 }); await p.waitForFunction(() => window.__mockDone, null, { timeout: 180000 });
  const { C, lesson, doc } = await p.evaluate(() => {
    const fs = JSON.parse(localStorage.getItem('mockfs')), now = Date.now();
    fs['chats/dm_leaves'] = { members: ['teacher1', 't-lena'], names: { teacher1: 'Me', 't-lena': 'Lena Park' }, roles: { teacher1: 'teacher', 't-lena': 'teacher' }, classId: null, createdBy: 't-lena', kind: 'dm', at: now, lastAt: now, last: { by: 't-lena', name: 'Lena Park', text: 'Leaves nothing', at: now } };
    fs['chats/dm_leaves/msgs/m1'] = { by: 't-lena', name: 'Lena Park', role: 'teacher', at: now, text: 'Leaves nothing' };
    // Only theirs: a meeting soon, in their own calendar.
    const from = now + 6e5; fs['sessions/private9'] = { owner: 'teacher1', kind: 'meeting', ownerName: 'Arda', title: 'Private meeting', start: from, mins: 60, online: false, classId: null, attendees: [] };
    localStorage.setItem('mockfs', JSON.stringify(fs)); sessionStorage.setItem('mockuid', 'teacher1');
    const d = JSON.parse(localStorage.getItem('mockdemo')); return { C: `/class/${d.classId}`, lesson: d.itemId, doc: Object.entries(fs).find(([k, v]) => /^sharedDocs\/[^/]+$/.test(k) && v.kind === 'doc' && v.owner === 'teacher1')[0].split('/')[1] }; });
  const at = (path) => p.waitForFunction((x) => location.pathname === x, path), place = (k) => p.locator('.pho-bar .pho-place', { hasText: k });
  const listening = () => p.evaluate(() => [...(window.__listening ?? new Map()).values()].sort());
  // The page has let go of what it asked for ahead (lib/dataAhead.ts, 20 seconds) and is still.
  const rest = async () => { await p.waitForTimeout(24000); return listening(); };
  const over = (now, was) => { const left = [...was]; return now.filter((x) => { const i = left.indexOf(x); if (i < 0) return true; left.splice(i, 1); return false; }); };
  // Who is in the document now (collab/provider.ts). `who` beside it is who has ever written in it, and stays.
  const here = () => p.evaluate((doc) => Object.keys(JSON.parse(localStorage.getItem('mockrtdb') || '{}').collab?.[`f${doc.replace(/^f/, '')}`]?.aw ?? {}), doc);

  const go = (to) => p.evaluate((to) => { history.pushState({ idx: (history.state?.idx ?? 0) + 1, key: String(Math.random()) }, '', to); dispatchEvent(new PopStateEvent('popstate', { state: history.state })); }, to);

  await p.goto(base + '/'); await p.locator('a[href*="/class/"]').first().waitFor();
  const first = await rest();
  assert.ok(first.length, 'The test hears of no listeners at all.');
  // Every kind of page, twice, the second time from what is remembered.
  for (let round = 0; round < 2; round++) {
    await place('Classes').tap(); await at('/classes');
    const row = p.locator(`a[href$="${C}"]`).first(); await row.scrollIntoViewIfNeeded(); await row.tap(); await at(C);
    await p.locator(`#root a[href*="/lesson/${lesson}"]`).first().tap(); await at(`${C}/lesson/${lesson}`); await p.locator('main.task-frame').first().waitFor(); await p.waitForTimeout(1500);
    await p.goBack(); await at(C); await p.waitForTimeout(600); await p.goBack(); await at('/classes');
    await place('Calendar').tap(); await at('/timetable'); await p.getByText('Private meeting').first().waitFor();
    // A voice note being recorded when the chat is left.
    await place('People').tap(); await at('/people'); await p.waitForTimeout(800);
    if (!round) { await p.getByText('Leaves nothing').first().tap(); const mic = p.getByRole('button', { name: 'Record a voice note' }); await mic.waitFor(); await mic.tap(); await p.waitForFunction(() => window.mics.length); await p.waitForTimeout(700); }
    else { await p.getByText('Lena Park').first().tap(); await p.waitForTimeout(1200); }
    await go('/'); await at('/'); await p.locator('a[href*="/class/"]').first().waitFor();
    await go(`/doc/${doc}`);
    await p.locator('.dp-main .ProseMirror').first().waitFor(); await p.waitForTimeout(1500);
    assert.equal((await here()).length, 1, 'The test doesn’t hear who is in the document.'); await go('/'); await at('/');
  }
  const after = await rest();
  assert.deepEqual(over(after, first), [], 'Something of a page that was left is still listened to.');
  assert.deepEqual(await p.evaluate(() => window.mics.map((t) => t.readyState)), ['ended'], 'A microphone stays on after its chat is left.');
  assert.equal(await p.evaluate(() => [...window.players].filter((m) => !m.paused).length), 0, 'A sound goes on after its page is left.');
  assert.deepEqual(await here(), [], 'Somebody is still shown as being in a document they left.');

  // Somebody else signs in, in the same tab, with the database far away: only what is remembered could show at once.
  const theirs = /Demo class|Present perfect|Second conditional|Private meeting/, words = () => p.locator('#root').innerText();
  assert.match(await words(), theirs, 'Nothing of the first teacher’s to look for.');
  await p.evaluate(() => {
    const fs = JSON.parse(localStorage.getItem('mockfs')), users = JSON.parse(localStorage.getItem('mockauth') || '{}');
    fs['users/other9'] = { ...fs['users/teacher1'], name: 'Other Teacher', email: 'other@example.com', orgId: null }; users.other9 = { uid: 'other9', email: 'other@example.com', displayName: 'Other Teacher', password: 'other-word' };
    localStorage.setItem('mockfs', JSON.stringify(fs)); localStorage.setItem('mockauth', JSON.stringify(users)); sessionStorage.setItem('mockfs-lag', '2000'); window.sameTab = true;
  });
  const signed = (how) => p.evaluate(async (how) => { const m = await import('/test/mock/auth.ts'), auth = m.getAuth(); if (how === 'out') { if (!auth.currentUser) throw new Error('Not the app’s own sign-in.'); await m.signOut(auth); } else await m.signInWithEmailAndPassword(auth, 'other@example.com', 'other-word'); }, how);
  // A new account’s first pages have little on them, so what is remembered is looked at itself too (lib/lastKnown.ts).
  const kept = () => p.evaluate(async () => JSON.stringify((await import('/src/lib/lastKnown.ts')).lastKnown('sessions own') ?? null));
  assert.match(await kept(), /Private meeting/, 'The test doesn’t see what is remembered.');
  await signed('out'); await p.waitForTimeout(2500);
  assert.deepEqual((await listening()).filter((x) => /teacher1/.test(x)), [], 'Signed out, and their things are still listened to.');
  assert.doesNotMatch(await words(), theirs, 'Signed out, and their things are still on the page.');
  await p.evaluate(() => { window.seen = new Set(); const root = document.getElementById('root'); new MutationObserver(() => window.seen.add(root.innerText)).observe(root, { childList: true, subtree: true, characterData: true }); });
  await signed('in'); assert.equal(await kept(), 'null', 'What one account had is remembered for the next.');
  await p.locator('.pho-bar').waitFor();
  for (const k of ['Classes', 'Calendar', 'People', 'Home']) { await place(k).tap(); await p.waitForTimeout(2600); }
  assert.ok(await p.evaluate(() => window.sameTab), 'The page started again, so this proves nothing.');
  const seen = await p.evaluate(() => [...window.seen]); assert.ok(seen.length > 3, 'Nothing was drawn for the second teacher.');
  assert.deepEqual(seen.filter((t) => theirs.test(t)).map((t) => t.slice(0, 300)), [], 'Another account saw what the one before had.');
  console.log('PASS: once a page is left nothing of it goes on, and the next person sees none of it.');
} finally { await browser?.close(); server.kill(); }
