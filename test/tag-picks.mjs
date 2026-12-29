// Two learners with the same name: a tag reaches only the one who was picked. A journey of test/smoke.mjs.
import assert from 'node:assert/strict';
import { seedPeople } from './people-seed.mjs';

export const tagPickJourneys = ({ session, BASE, axe = null, found = [] }) => ({
  'Tagging someone: of two learners with one name, only the one picked is told, in a chat and in a discussion': async (b) => {
    const s = await session(b), p = s.p, d = await seedPeople(p, BASE);
    const two = await p.evaluate(async (C) => {
      const { doc, setDoc, updateDoc } = await import('/test/mock/firestore.ts');
      const all = Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => new RegExp(`^classes/${C}/learners/[^/]+$`).test(k)).map(([k, v]) => ({ id: k.split('/').pop(), ...v })).slice(0, 2), names = Object.fromEntries(all.map((l) => [l.id, 'Mia Chan'])), now = Date.now();
      for (const l of all) await updateDoc(doc({}, 'classes', C, 'learners', l.id), { displayName: 'Mia Chan' });
      await setDoc(doc({}, 'chats', 'g-two'), { kind: 'group', title: 'Two Mias', classId: C, createdBy: 'teacher1', members: ['teacher1', ...all.map((l) => l.id)], names: { teacher1: 'Arda', ...names }, roles: { teacher1: 'teacher', ...Object.fromEntries(all.map((l) => [l.id, 'learner'])) }, at: now, lastAt: now, seen: {}, last: { id: 'one', text: 'Is it at six?', name: 'Mia Chan', by: all[1].id, mentions: [] } });
      await setDoc(doc({}, 'chats', 'g-two', 'msgs', 'one'), { by: all[1].id, name: 'Mia Chan', role: 'learner', at: now, text: 'Is it at six?', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Is it at six?' }] }] }, blocks: 0, mentions: [] });
      await setDoc(doc({}, 'classes', C, 'threads', 'trip'), { title: 'The class trip', body: 'Friday or Saturday?', by: 'teacher1', byName: 'Arda', teacher: true, at: now, lastAt: now, replyCount: 0, pinned: false, locked: false, hidden: false, approved: true, link: null, reactions: {}, mentions: [] });
      return all.map((l) => ({ id: l.id, uid: l.authUid }));
    }, d.classId);
    const db = (part) => p.evaluate((part) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.includes(part)).map(([, v]) => v), part);
    // In a chat: what each wrote last tells them apart.
    await p.goto(`${BASE}/people?c=g-two`); const box = p.locator('.chat-box .ProseMirror'); await box.waitFor(); await box.click(); await p.keyboard.type('Hello @mia');
    const list = p.getByRole('listbox', { name: 'Tag someone' }); await list.getByText('Wrote “Is it at six?”').waitFor(); await list.getByText('Hasn’t written here lately').waitFor();
    const [listEnd, wordsTop] = await Promise.all([list.evaluate((e) => e.getBoundingClientRect().bottom), box.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e.querySelector('p')); return r.getBoundingClientRect().top; })]); assert.ok(listEnd <= wordsTop + 1, 'the list covers what is being written');
    if (axe) await axe(p, 'Two people with one name in the list to tag', found);
    await list.getByRole('option', { name: /Is it at six/ }).click(); await p.keyboard.press('Enter'); await p.locator('.bub.mine', { hasText: '@Mia Chan' }).waitFor();
    assert.deepEqual((await db('chats/g-two/msgs/')).find((m) => m.by === 'teacher1').mentions, [two[1].id]);
    // In a discussion, where the tag is plain words.
    await p.goto(`${BASE}/class/${d.classId}?tab=discussion`); await p.getByText('The class trip').first().click();
    const reply = p.locator('.thread .composer textarea'); await reply.click(); await reply.pressSequentially('Bring a map, @Mia');
    const offer = p.locator('.mention-sug button'); await offer.filter({ hasText: 'Number 1 in the class list' }).waitFor(); await offer.filter({ hasText: 'Number 2 in the class list' }).click(); await reply.press('Enter');
    await p.locator('.post-text', { hasText: 'Bring a map' }).waitFor();
    await p.waitForFunction((C) => Object.keys(JSON.parse(localStorage.mockfs)).some((k) => k.startsWith(`classes/${C}/notices/`)), d.classId);
    assert.deepEqual((await db('/threads/trip/posts/'))[0].mentions, [two[1].uid]);
    assert.deepEqual((await db(`classes/${d.classId}/notices/`)).map((n) => n.to), [two[1].id], 'somebody else was told');
    // Typed by hand it means both, as before.
    await reply.click(); await reply.pressSequentially('Thank you @Mia, see you there.'); await reply.press('Enter'); await p.locator('.post-text', { hasText: 'see you there' }).waitFor();
    assert.deepEqual((await db('/threads/trip/posts/')).find((x) => x.body.includes('see you')).mentions.sort(), two.map((l) => l.uid).sort());
    return s;
  },
});
