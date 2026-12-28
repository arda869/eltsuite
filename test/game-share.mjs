// Share on a minigame's own page: colleagues get the file, learners get only the game, played in their chat with the teacher.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { seedPeople } from './people-seed.mjs';

const OUT = process.env.GAME_SHARE_SHOTS || '';
export async function gameShare(s, base, axe, out) {
  const p = s.p, demo = await seedPeople(p, base);
  if (OUT) await mkdir(OUT, { recursive: true });
  const shot = async (name) => { if (!OUT) return; await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}/${name}.png` }); };
  await p.addInitScript(() => { if (!window.__miniReal) { window.__miniQuality = 0; window.__miniPlain = true; } });
  const fs = () => p.evaluate(() => JSON.parse(localStorage.mockfs)), as = async (who) => { await p.goto(`${base}/dev.html?as=${who}`); await p.waitForFunction((w) => window.__mockDone && (w === 'teacher') === (sessionStorage.getItem('mockuid') === 'teacher1'), who, { timeout: 60000 }); };
  await p.evaluate(async () => {
    const { doc, setDoc, Timestamp } = await import('/test/mock/firestore.ts'), at = Timestamp?.now ? Timestamp.now() : null, c = document.createElement('canvas'); c.width = 60; c.height = 40; c.getContext('2d').fillRect(5, 5, 30, 20);
    const file = (id, title, mini) => setDoc(doc({}, 'sharedDocs', id), { kind: 'minigame', title, owner: 'teacher1', ownerName: 'Arda', docKey: 'k' + id, members: {}, memberIds: [], createdAt: at, updatedAt: at, mini: { game: 'bridge', title: '', settings: { time: 0, lives: 3, shuffle: false, sound: false, rush: false }, ...mini } });
    await file('gs-one', 'At the airport', { items: [{ w: 'ab', c: 'Two letters', p: ['media:pic1'] }] });
    await setDoc(doc({}, 'sharedDocs', 'gs-one', 'media', 'pic1'), { data: c.toDataURL(), type: 'image/png', size: 100 });
    await file('gs-empty', 'Not ready', { items: [{ w: '', c: '' }] });
    await file('gs-sample', 'Around town', { items: [{ w: 'bank', c: 'You keep money here.' }], sample: { name: 'Around town', lines: ['bank\nYou keep money here.'] } });
    // A class whose Messages are off, and its one learner.
    await setDoc(doc({}, 'classes', 'c-quiet'), { teacherId: 'teacher1', teacherIds: ['teacher1'], name: 'Quiet class', status: 'active', messaging: { mode: 'off' } });
    await setDoc(doc({}, 'classes', 'c-quiet', 'learners', 'l-sam'), { displayName: 'Sam Reed', authUid: 'u-sam' });
  });
  const share = p.getByRole('dialog', { name: /^Share “/ }), send = share.getByRole('button', { name: 'Send', exact: true });
  const openShare = async (id) => { await p.goto(`${base}/doc/${id}`); await p.getByRole('button', { name: 'Share', exact: true }).click(); await p.getByRole('menuitem', { name: 'Share with colleagues or learners…', exact: true }).click(); };
  const pick = async (name) => { const box = share.getByRole('combobox').first(); await box.click(); await box.fill(name); await p.getByRole('option', { name: new RegExp(name) }).first().click(); };
  const gamesIn = async (chat) => Object.entries(await fs()).filter(([k, m]) => k.startsWith(`chats/${chat}/msgs/`) && k.split('/').length === 4 && JSON.stringify(m.content ?? '').includes('miniGame')).map(([, m]) => m);

  // ---- a learner and a colleague, in one press
  await openShare('gs-one'); await share.getByRole('combobox', { name: 'Add colleagues and learners' }).waitFor();
  await pick('Mia'); await share.getByText('Mia gets the game to play, in the chat with you.', { exact: false }).waitFor();
  assert.equal(await share.getByLabel(/can do$/).count(), 0, 'Nothing to choose for a learner: they only play');
  assert.equal(await share.getByRole('checkbox').count(), 0, 'The chat is where a learner plays it');
  await pick('Lena'); await share.getByLabel('What colleagues can do').waitFor(); await share.getByText(/^Colleagues change this same file/).waitFor();
  await share.getByRole('textbox', { name: 'Add a message' }).fill('Try this before Thursday.');
  if (axe) await axe(p, 'Sharing a minigame with a learner and a colleague', out); await shot('1-share-window');
  await send.click(); await share.getByText('Shared with Lena. Mia can play the game now, in the chat with you.').waitFor(); await shot('2-shared');
  const file = (await fs())['sharedDocs/gs-one'];
  assert.deepEqual(file.memberIds, ['t-lena'], 'Only the colleague is given the file'); assert.deepEqual(Object.keys(file.members), ['t-lena']);
  const [hers] = await gamesIn(demo.miaChat), [lenas] = await gamesIn(demo.lenaChat);
  assert.ok(hers && !hers.file, 'The learner gets the game, with no way to the file'); assert.equal(lenas.file.id, 'gs-one');
  assert.ok(!JSON.stringify(hers.content).includes('pic1'), 'With its own picture'); assert.match(JSON.stringify(hers.content), /Try this before Thursday/);
  // Again to the same learner: they are never on the list of people with access.
  assert.equal(await share.locator('.s2-list').getByText('Mia', { exact: false }).count(), 0);

  // ---- a colleague's own copy, and the game for a learner, together
  await p.evaluate(() => { const a = JSON.parse(localStorage.mockfs); a['sharedDocs/gs-one'].members = {}; a['sharedDocs/gs-one'].memberIds = []; localStorage.mockfs = JSON.stringify(a); });
  await openShare('gs-one'); await pick('Mia'); await pick('Lena'); await share.getByLabel('What colleagues can do').click(); await p.getByRole('option', { name: 'Get a copy' }).click();
  await share.getByText(/^Colleagues get a copy of their own/).waitFor(); await share.getByRole('button', { name: 'Send a copy', exact: true }).click(); await share.getByText('Sent to Lena. They get a copy of their own, and yours stays the same. Mia can play', { exact: false }).waitFor();
  assert.equal((await gamesIn(demo.miaChat)).length, 2); assert.ok((await fs())['sharedDocs/gs-one'].memberIds.every((k) => k === 't-lena'));

  // ---- Messages off in the learner's class: nobody is told, and nothing is given
  await pick('Sam'); await send.click(); await share.getByText('Sam hasn’t been told, because messages are off in the class. Give Sam a link to play instead', { exact: false }).waitFor();
  assert.ok((await fs())['sharedDocs/gs-one'].memberIds.every((k) => k === 't-lena'));

  // ---- a game with nothing to play yet, and one with its sample words
  await openShare('gs-empty'); await pick('Mia'); await send.click(); await share.getByRole('alert').getByText(/needs/).waitFor(); assert.equal((await gamesIn(demo.miaChat)).length, 2);
  await p.goto(`${base}/minigames`); const row = p.locator('.fr, tr, li, [data-menu-row]', { hasText: 'Around town' }).filter({ has: p.getByRole('button', { name: /^More/ }) }).last();
  await row.getByRole('button', { name: /^More/ }).first().click(); await p.getByRole('menuitem', { name: 'Share…', exact: true }).click();
  await p.getByRole('button', { name: 'Share it', exact: true }).click(); await share.waitFor(); await pick('Mia'); await share.getByText('Mia gets the game to play', { exact: false }).waitFor(); await p.keyboard.press('Escape');

  // ---- the learner plays it in the chat, and the file stays closed to them
  await as('Mia'); await p.goto(`${base}/people?c=${demo.miaChat}`); const card = p.locator('.pp-main .bub .gamecard', { hasText: 'At the airport' }).last(); await card.waitFor();
  assert.equal(await p.locator('.pp-main .bub a[href*="/doc/gs-one"]').count(), 0); if (axe) await axe(p, 'A shared minigame, for a learner', out); await p.locator('.pp-main .bub', { hasText: 'Try this before Thursday.' }).evaluate((e) => e.scrollIntoView({ block: 'center' })); await shot('3-learner-chat');
  await card.getByRole('button', { name: 'Play At the airport' }).click(); const room = p.getByRole('dialog', { name: 'At the airport' }), key = (k) => room.locator('.mini-choices button').getByText(k, { exact: true }).first();
  await key('a').click({ timeout: 60000 }); await key('b').click(); await room.locator('.mini-stars').waitFor({ timeout: 30000 }); await room.getByText('Arda can see your best score.').waitFor(); await room.getByRole('button', { name: 'Close', exact: true }).last().click();
  await card.locator('.gamecard-score').getByText('1 go', { exact: true }).waitFor();
  await p.goto(`${base}/doc/gs-one`); await p.waitForTimeout(2500); assert.equal(await p.locator('.mini-room, .mini-pair').count(), 0, 'A learner can’t open the file'); await shot('4-learner-file');
  await as('teacher');
}
