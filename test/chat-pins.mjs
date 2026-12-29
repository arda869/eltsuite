// Pinned chats stay at the top of a person's own list, on all their devices. A journey of test/smoke.mjs.
import assert from 'node:assert/strict';
import { seedPeople } from './people-seed.mjs';

export const chatPinJourneys = ({ session, BASE, axe = null, found = [] }) => ({
  'Pinned chats: they stay at the top with the newest first, five at most, and the others in the chat see nothing of it': async (b) => {
    const s = await session(b), p = s.p, d = await seedPeople(p, BASE); await p.goto(`${BASE}/people`);
    const row = (name) => p.locator('.pp-row', { has: p.getByText(name, { exact: true }) }).first(), group = p.getByRole('group', { name: 'Pinned', exact: true });
    const pin = async (name, does = 'Pin') => { await row(name).click({ button: 'right' }); await p.getByRole('menuitem', { name: does, exact: true }).click(); };
    const names = () => group.locator('.pp-row-t b').allInnerTexts();
    await row('Daniel Brooks').waitFor(); await pin('Daniel Brooks'); await group.waitFor(); await pin('Teachers’ team'); await p.waitForFunction(() => document.querySelectorAll('.pp-pin').length === 2);
    assert.deepEqual(await names(), ['Teachers’ team', 'Daniel Brooks'], 'the newest is not first');
    assert.equal(await p.locator('.pp-row', { has: p.getByText('Daniel Brooks', { exact: true }) }).count(), 1, 'a pinned chat is in the list twice');
    // A new message moves it up among the pinned ones, and it stays there.
    await p.evaluate(async () => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); const id = ['dm', ...['teacher1', 't-daniel'].sort()].join('_'); await updateDoc(doc({}, 'chats', id), { lastAt: Date.now(), last: { id: 'n', text: 'One more thing', name: 'Daniel Brooks', by: 't-daniel', mentions: [] } }); });
    await p.waitForFunction(() => document.querySelector('.pp-list [role=group] .pp-row-t b')?.textContent === 'Daniel Brooks');
    if (axe) await axe(p, 'Pinned chats', found);
    // Nothing of it is on the chats, which the others in them read.
    assert.deepEqual(await p.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k, v]) => /pin/i.test(k) || (k.startsWith('chats/') && /"pin/i.test(JSON.stringify(v)))).map(([k]) => k)), ['chatPins/teacher1']);
    // Five at most.
    await pin('Lena Park'); await pin('Mia Chan'); await pin('Notes to self'); await p.waitForFunction(() => document.querySelectorAll('.pp-pin').length === 5);
    await pin('Demo class'); await p.getByText('Unpin one of them first, then pin this one.').waitFor(); await p.getByRole('button', { name: 'Got it' }).click();
    await pin('Lena Park', 'Unpin'); await p.waitForFunction(() => document.querySelectorAll('.pp-pin').length === 4);
    // Another device: the same account, opened again. And the ••• of the chat, and the short list.
    await p.reload(); await group.waitFor(); assert.equal((await names()).length, 4);
    await p.goto(`${BASE}/people?c=${d.lenaChat}`); await p.locator('.chat-acts').getByRole('button', { name: 'More', exact: true }).click(); await p.getByRole('menuitem', { name: 'Pin', exact: true }).click();
    await p.waitForFunction(() => document.querySelectorAll('.pp-pin').length === 5);
    await p.goto(`${BASE}/`); await p.getByRole('button', { name: /^Messages/ }).first().click(); await p.locator('.dock-list .pp-pin').first().waitFor();
    // On a phone the menu is a sheet, called after the person only.
    await p.setViewportSize({ width: 390, height: 760 }); await p.goto(`${BASE}/people`); await row('Daniel Brooks').click({ button: 'right' }); await p.getByRole('menuitem', { name: 'Unpin', exact: true }).waitFor();
    await p.locator('.ctx-sheet').getByText('Daniel Brooks', { exact: true }).waitFor();
    return s;
  },
});
