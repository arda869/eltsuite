// A minigame in a message: sent from the chat and from Share, played over it, and the scores.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { HEARD } from './heard.mjs';
import { seedPeople } from './people-seed.mjs';

const OUT = process.env.GAMES_SHOTS || '';
export async function chatGames(s, base, axe, out) {
  const p = s.p, demo = await seedPeople(p, base); if (OUT) await mkdir(OUT, { recursive: true });
  const shot = async (name) => { if (!OUT) return; await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}/${name}.png` }); };
  await p.addInitScript(() => { window.__miniQuality = 0; window.__miniPlain = true; });
  // What the page asks for, to know when the player comes.
  const asked = []; p.on('request', (r) => asked.push(new URL(r.url()).pathname));
  const engine = () => asked.filter((x) => /\/minigames\/(MiniPlayer\.tsx|three\/)/.test(x));
  const fs = () => p.evaluate(() => JSON.parse(localStorage.mockfs)), as = async (who) => { await p.goto(`${base}/dev.html?as=${who}`); await p.waitForFunction((w) => window.__mockDone && (w === 'teacher') === (sessionStorage.getItem('mockuid') === 'teacher1'), who, { timeout: 60000 }); };
  // A game of one word, with a picture and a recording, in My Files.
  await p.evaluate(async () => {
    const { doc, setDoc, Timestamp } = await import('/test/mock/firestore.ts'), c = document.createElement('canvas'); c.width = 60; c.height = 40; c.getContext('2d').fillRect(5, 5, 30, 20);
    const at = Timestamp?.now ? Timestamp.now() : null;
    await setDoc(doc({}, 'sharedDocs', 'mg-one'), { kind: 'minigame', title: 'At the airport', owner: 'teacher1', ownerName: 'Arda', docKey: 'k', members: {}, memberIds: [], createdAt: at, updatedAt: at, mini: { game: 'bridge', title: '', items: [{ w: 'ab', c: 'Two letters', p: ['media:pic1'] }], sounds: [{ say: 'ab', audioId: 'snd1', by: 'own' }], settings: { time: 0, lives: 3, shuffle: false, sound: false, rush: false } } });
    await setDoc(doc({}, 'sharedDocs', 'mg-one', 'media', 'pic1'), { data: c.toDataURL(), type: 'image/png', size: 100 });
    await setDoc(doc({}, 'sharedDocs', 'mg-one', 'media', 'snd1'), { data: 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=', type: 'audio/wav', size: 60 });
  });
  const main = p.locator('.pp-main'), card = (name) => main.locator('.bub .gamecard', { hasText: name }).last();

  // ---- from the + of the chat with a learner
  await p.goto(`${base}/people?c=${demo.miaChat}`); await main.getByRole('button', { name: 'Add', exact: true }).click(); await p.getByRole('menuitem', { name: 'Minigame…', exact: true }).click();
  const win = p.getByRole('dialog', { name: 'Add a minigame' }); await win.getByRole('group', { name: 'Examples' }).waitFor(); if (axe) await axe(p, 'Choosing a minigame', out); await shot('1-choosing');
  await win.getByRole('button', { name: /At the airport/ }).click(); await win.getByRole('button', { name: 'Add to the message', exact: true }).click(); await win.waitFor({ state: 'detached' });
  await main.locator('.chat-box .gamecard', { hasText: 'At the airport' }).waitFor(); await shot('2-writing');
  await main.getByRole('button', { name: 'Send', exact: true }).click(); await card('At the airport').waitFor();
  await main.getByText('Nobody has played yet. Best scores appear here.').waitFor(); await shot('3-sent');
  const sent = Object.entries(await fs()).find(([k, m]) => k.startsWith(`chats/${demo.miaChat}/msgs/`) && k.split('/').length === 4 && JSON.stringify(m.content ?? '').includes('miniGame'));
  const media = Object.keys(await fs()).filter((k) => k.startsWith(`chats/${demo.miaChat}/media/`)); assert.equal(media.length, 2, 'The picture and the recording are in the chat');
  assert.ok(!JSON.stringify(sent[1].content).includes('pic1'), 'The copy uses the chat’s own picture');
  assert.match((await fs())[`chats/${demo.miaChat}`].last.text, /Minigame: At the airport/);
  assert.deepEqual(engine(), [], 'Nothing of the game loads before Play');
  // It is among the things shared in the chat, and leads back to its message.
  await p.getByRole('tab', { name: 'Shared materials', exact: true }).click(); await main.locator('.pp-thing', { hasText: 'At the airport' }).getByText(/Minigame · You/).waitFor();
  await main.locator('.pp-thing', { hasText: 'At the airport' }).getByRole('button').first().click(); await card('At the airport').waitFor();
  // A later change to the file doesn't reach what was sent.
  await p.evaluate(() => { const a = JSON.parse(localStorage.mockfs); a['sharedDocs/mg-one'].mini.items[0].w = 'zz'; localStorage.mockfs = JSON.stringify(a); });

  // ---- the learner plays, and sees their own best
  await as('Mia'); asked.length = 0; await p.goto(`${base}/people?c=${demo.miaChat}`); await card('At the airport').waitFor(); await main.getByText('Arda sees your best score.').waitFor();
  if (axe) await axe(p, 'A minigame in a message', out); await shot('4-learner-card'); assert.deepEqual(engine(), []);
  assert.equal(await main.getByRole('button', { name: /Keep a copy|Add to a lesson/ }).count(), 0, 'A learner only plays');
  await card('At the airport').getByRole('button', { name: 'Play At the airport' }).click(); const room = p.getByRole('dialog', { name: 'At the airport' }); await room.locator('.mini-choices button').first().waitFor({ timeout: 60000 });
  if (axe) await axe(p, 'Playing over a chat', out); await shot('5-playing');
  // Closed half way, it carries on.
  await room.locator('.mini-choices button').getByText('a', { exact: true }).first().click(); await room.getByRole('button', { name: 'Close', exact: true }).last().click(); await room.waitFor({ state: 'detached' });
  await card('At the airport').getByText('Carry on').click(); await room.locator('.mini-choices button').getByText('b', { exact: true }).first().click(); await room.locator('.mini-stars').waitFor({ timeout: 30000 });
  await room.getByText('Arda can see your best score.').waitFor(); await shot('6-finished'); await room.getByRole('button', { name: 'Close', exact: true }).last().click();
  await card('At the airport').locator('.gamecard-score').getByText('1 go', { exact: true }).waitFor(); await main.getByText('Played · 1').waitFor(); await shot('7-learner-after');
  const plays = Object.entries(await fs()).filter(([k]) => /\/games\/.*\/plays\//.test(k)); assert.equal(plays.length, 1); assert.equal(plays[0][1].by, demo.mia); assert.equal(plays[0][1].r, 1);

  // A game that is listened to, with no recordings: over the chat too, the AI voice says the word to the learner.
  await p.evaluate(({ from, data }) => {
    const a = JSON.parse(localStorage.mockfs), copy = JSON.parse(JSON.stringify(data)), node = (x) => (x.type === 'miniGame' ? x : (x.content ?? []).map(node).find(Boolean)), game = node(copy.content);
    game.attrs.id = 'mg-heard'; game.attrs.mini = { game: 'safari', title: 'Ship or sheep', items: [{ w: 'ship', c: 'sheep' }, { w: 'cup', c: 'cap' }], settings: { ...game.attrs.mini.settings, sound: true } };
    a[from.replace(/[^/]+$/, 'heard1')] = copy; localStorage.mockfs = JSON.stringify(a);
  }, { from: sent[0], data: sent[1] });
  await p.addInitScript(HEARD); await p.goto(`${base}/people?c=${demo.miaChat}`); await card('Ship or sheep').getByRole('button', { name: 'Play Ship or sheep' }).click();
  await p.waitForFunction(() => window.__spoken.some(([said]) => said === 'ship'), null, { timeout: 60000 });
  assert.deepEqual(await p.evaluate(() => window.__spokenWords.find((x) => x.text === 'ship').against), ['sheep']); assert.ok(await p.evaluate(() => window.__spokenWords.every((x) => !x.code)), 'a learner asks as themselves');
  await p.getByRole('dialog', { name: 'Ship or sheep' }).getByRole('button', { name: 'Close', exact: true }).last().click(); await p.evaluate((k) => { const a = JSON.parse(localStorage.mockfs); delete a[k]; localStorage.mockfs = JSON.stringify(a); }, sent[0].replace(/[^/]+$/, 'heard1'));

  // ---- the teacher sees it; the same game shared from its page goes to a colleague as a card
  await as('teacher'); await p.goto(`${base}/people?c=${demo.miaChat}`); await main.locator('.gamecard-plays li', { hasText: 'Mia' }).waitFor(); await shot('8-teacher-results');
  await p.goto(`${base}/doc/mg-one`); await p.getByRole('button', { name: 'Share', exact: true }).click(); await p.getByRole('menuitem', { name: 'Share with colleagues or learners…', exact: true }).click(); const share = p.getByRole('dialog', { name: /^Share “/ });
  await share.getByRole('combobox').first().click(); await share.getByRole('combobox').first().fill('Lena'); await p.getByRole('option', { name: /Lena/ }).first().click(); await share.getByRole('button', { name: 'Send', exact: true }).click();
  await p.waitForFunction((id) => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, m]) => k.startsWith(`chats/${id}/msgs/`) && JSON.stringify(m.content ?? '').includes('miniGame') && m.file?.id === 'mg-one'), demo.lenaChat);
  // A colleague's game: a copy of their own, and into a lesson.
  await p.evaluate((id) => { const a = JSON.parse(localStorage.mockfs), k = Object.keys(a).find((k) => k.startsWith(`chats/${id}/msgs/`) && JSON.stringify(a[k].content ?? '').includes('miniGame')); a[k].by = 't-lena'; a[k].name = 'Lena Park'; localStorage.mockfs = JSON.stringify(a); }, demo.lenaChat);
  await p.goto(`${base}/people?c=${demo.lenaChat}`); await card('At the airport').getByRole('button', { name: 'Add to a lesson…', exact: true }).waitFor(); await card('At the airport').getByRole('link', { name: 'Open the file', exact: true }).waitFor(); await shot('9-colleague-card');
  await card('At the airport').getByRole('button', { name: 'Keep a copy', exact: true }).click(); await p.getByText('Your copy is in My Files').waitFor();
  const all = await fs(), mine = Object.entries(all).filter(([k, d]) => /^sharedDocs\/[^/]+$/.test(k) && d.kind === 'minigame' && k !== 'sharedDocs/mg-one' && d.owner === 'teacher1' && d.title.startsWith('At the airport')); assert.equal(mine.length, 1);
  const kept = Object.keys(all).filter((k) => k.startsWith(mine[0][0] + '/media/')).map((k) => k.split('/')[3]); assert.equal(kept.length, 2); assert.ok(kept.every((id) => JSON.stringify(mine[0][1].mini).includes(id)), 'The copy uses its own picture and recording');

  // ---- a phone
  await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${base}/people?c=${demo.lenaChat}`); await card('At the airport').waitFor(); await shot('10-phone-card'); await card('At the airport').getByRole('button', { name: 'Play At the airport' }).click(); await room.locator('.mini-choices button').first().waitFor({ timeout: 60000 }); await shot('11-phone-playing');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}
