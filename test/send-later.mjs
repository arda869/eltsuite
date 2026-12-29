// Send later: words that wait where only their writer sees them, and what our server does when their time comes (the real
// functions/messaging/later.js, on the stand-in database). Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { seedPeople } from './people-seed.mjs';

/** What the server does every minute, at this moment. */
const itIs = (p, at) => p.evaluate(async (at) => {
  const { sendDue } = await import('/functions/messaging/later.js'), { adminDb } = await import('/test/mock/quiz-admin.ts'), told = [];
  return { sent: await sendDue(adminDb, async (r) => void told.push(r), at), told };
}, at);
const kept = (p) => p.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith('laterMessages/')).map(([, v]) => v));
const inChat = (p, id, text) => p.evaluate(({ id, text }) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k, v]) => k.startsWith(`chats/${id}/msgs/`) && v.text === text).length, { id, text });

export const sendLaterJourneys = ({ session, BASE, axe = null, found = [] }) => ({
  'Send later: a message waits where only its writer sees it, can be changed, and arrives once': async (b) => {
    const s = await session(b), p = s.p, d = await seedPeople(p, BASE), id = d.lenaChat;
    await p.goto(`${BASE}/people?c=${id}`);
    const box = p.locator('.chat-box .ProseMirror'), foot = p.getByRole('region', { name: 'Messages to send later' }), win = p.getByRole('dialog', { name: 'Send later' });
    await box.waitFor(); await box.click(); await p.keyboard.type('See you on Monday.');
    const before = await p.evaluate((id) => JSON.stringify(JSON.parse(localStorage.mockfs)[`chats/${id}`]), id);
    await p.getByRole('button', { name: 'Send', exact: true }).click({ button: 'right' });
    await win.waitFor(); await win.getByText('See you on Monday.').waitFor();
    if (axe) await axe(p, 'Send later', found);
    await win.getByRole('button', { name: 'Tomorrow at 8:00' }).click();
    await foot.getByText('Goes tomorrow at 8:00').waitFor(); assert.equal((await box.innerText()).trim(), '');
    // Nothing in the chat, or in its line in the list, says that it waits.
    assert.equal(await inChat(p, id, 'See you on Monday.'), 0);
    const chatNow = await p.evaluate((id) => JSON.parse(localStorage.mockfs)[`chats/${id}`], id), was = JSON.parse(before);
    assert.deepEqual([chatNow.last, chatNow.lastAt], [was.last, was.lastAt]);
    await foot.getByRole('button', { name: 'Delete' }).click(); await p.getByRole('button', { name: 'Delete the message' }).click(); await foot.waitFor({ state: 'detached' });
    await box.click(); await p.keyboard.type('See you on Monday.');
    // The + has the same way, with a day and a time.
    await p.getByRole('button', { name: 'Add', exact: true }).click(); await p.getByRole('menuitem', { name: 'Send later…' }).click();
    const day = new Date(Date.now() + 5 * 86400e3), pad = (n) => String(n).padStart(2, '0'), iso = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
    await win.getByLabel('Another time: day').fill(iso); await win.getByLabel('Another time: time').fill('09:30');
    await win.getByRole('button', { name: 'Send later', exact: true }).click(); await foot.getByText('at 9:30').waitFor();
    assert.equal((await kept(p))[0].at, new Date(`${iso}T09:30`).getTime(), 'another moment was kept');
    // Changed: the words and the time.
    await foot.getByRole('button', { name: 'Change' }).click(); const change = p.getByRole('dialog', { name: 'Change the message' });
    await change.locator('.ProseMirror').click(); await p.keyboard.press('Control+End'); await p.keyboard.type(' Bring the list.');
    await change.getByRole('button', { name: 'Tomorrow at 8:00' }).click(); await foot.getByText('See you on Monday. Bring the list.').waitFor(); await foot.getByText('Goes tomorrow at 8:00').waitFor();
    assert.equal((await kept(p)).length, 1);
    // Its time comes, twice over: it is there once, and doesn’t wait any more.
    const [w] = await kept(p); assert.equal((await itIs(p, w.at - 1000)).sent, 0);
    assert.equal((await itIs(p, w.at)).sent, 1); assert.equal((await itIs(p, w.at + 60e3)).sent, 0);
    await p.locator('.bub.mine', { hasText: 'Bring the list.' }).waitFor(); await foot.waitFor({ state: 'detached' });
    assert.equal(await inChat(p, id, 'See you on Monday. Bring the list.'), 1);
    // Send now, and Delete, which asks.
    for (const [words, name] of [['Now, please.', 'Send now'], ['Not at all.', 'Delete']]) {
      await box.click(); await p.keyboard.type(words); await p.getByRole('button', { name: 'Send', exact: true }).click({ button: 'right' });
      await win.getByRole('button', { name: 'Tomorrow at 8:00' }).click(); await foot.getByText(words).waitFor();
      await foot.getByRole('button', { name }).click();
      if (name === 'Delete') await p.getByRole('button', { name: 'Delete the message' }).click();
      await foot.waitFor({ state: 'detached' }); assert.equal((await kept(p)).length, 0);
      assert.equal(await inChat(p, id, words), name === 'Delete' ? 0 : 1);
    }
    return s;
  },
  'Send later: one that can’t go keeps its words and says why, also when its writer has left the chat': async (b) => {
    const s = await session(b), p = s.p, d = await seedPeople(p, BASE);
    await p.setViewportSize({ width: 390, height: 760 }); await p.goto(`${BASE}/people?c=${d.lenaChat}`);
    const box = p.locator('.chat-box .ProseMirror'), foot = p.getByRole('region', { name: 'Messages to send later' });
    // On a phone: from the +, with an empty box, the words are written in the window.
    await box.waitFor(); await p.getByRole('button', { name: 'Add', exact: true }).click(); await p.getByRole('menuitem', { name: 'Send later…' }).click();
    const win = p.getByRole('dialog', { name: 'Send later' }); await win.locator('.ProseMirror').click(); await p.keyboard.type('Good luck today.');
    await win.getByRole('button', { name: 'Tomorrow at 8:00' }).click(); await foot.getByText('Good luck today.').waitFor();
    if (axe) await axe(p, 'Send later on a phone', found);
    const wide = await foot.evaluate((e) => e.scrollWidth <= e.clientWidth && document.documentElement.scrollWidth <= innerWidth); assert.ok(wide, 'it is wider than the phone');
    await p.evaluate(async (id) => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'blockedPairs', id.slice(3)), { by: { 't-lena': true } }); }, d.lenaChat);
    const at = (await kept(p))[0].at, r = await itIs(p, at); assert.equal(r.sent, 0); assert.equal(r.told.length, 1);
    await foot.getByText('You couldn’t write to this person at that time, so your message wasn’t sent.').waitFor(); await foot.getByText('Good luck today.').waitFor();
    await p.evaluate(async (id) => { const { doc, deleteDoc } = await import('/test/mock/firestore.ts'); await deleteDoc(doc({}, 'blockedPairs', id.slice(3))); }, d.lenaChat);
    await foot.getByRole('button', { name: 'Send now' }).click(); await p.locator('.bub.mine', { hasText: 'Good luck today.' }).waitFor(); await foot.waitFor({ state: 'detached' });
    // They leave a group while something waits there.
    await p.goto(`${BASE}/people?c=g-team`); await box.click(); await p.keyboard.type('The rooms are fine.');
    await p.getByRole('button', { name: 'Add', exact: true }).click(); await p.getByRole('menuitem', { name: 'Send later…' }).click();
    await win.getByRole('button', { name: 'Tomorrow at 8:00' }).click(); await foot.getByText('The rooms are fine.').waitFor();
    await p.evaluate(async () => { const { doc, updateDoc, arrayRemove } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, 'chats', 'g-team'), { members: arrayRemove('teacher1') }); });
    await itIs(p, (await kept(p))[0].at); await p.goto(`${BASE}/people`);
    const left = p.locator('.later-left'); await left.getByText('You’re no longer in this chat').waitFor(); await left.getByText('The rooms are fine.').waitFor();
    return s;
  },
});
