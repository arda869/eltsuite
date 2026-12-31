// A teacher and a learner each keep their own side of their chat; a report is closed with a note, kept, opened again and
// downloaded; a learner who reports something serious sees where to get help. The rules are in test/safety-access.mjs.
import { PHONE, seedSafety } from './safety-journeys.mjs';

export const saferChats = ({ session, BASE, axe }) => {
  const want = (ok, say) => { if (!ok) throw Error(say); };
  const quiet = (s) => { if (s.errors.length) throw Error(s.errors.join('; ')); return s; };
  const as = async (s, uid, to) => { await s.p.evaluate((u) => sessionStorage.setItem('mockuid', u), uid); await s.p.goto(BASE + to); };
  const button = (p, name) => p.getByRole('button', { name, exact: true });
  const box = (p) => p.locator('.chat-editor .ProseMirror').last();
  const write = async (p, text) => { await box(p).click(); await p.keyboard.type(text); await button(p, 'Send').click(); };
  const uidOf = (p, id) => p.evaluate((m) => Object.entries(JSON.parse(localStorage.mockfs)).find(([k, v]) => /^users\/[^/]+$/.test(k) && v.learnerId === m)[0].slice(6), id);

  return {
    'Safer chats: a teacher deletes a chat with a learner from their own list only, and a new message brings it back': async (b) => {
      const s = await session(b), p = s.p, d = await seedSafety(p, BASE), mia = await uidOf(p, d.mia), chat = `/people?c=${d.miaChat}`, old = 'Your survey questions are clear. Well done.';
      await as(s, 'teacher1', chat); await p.getByText(old).waitFor();
      const row = p.locator('.pp-side .pp-row', { hasText: 'Mia Chan' });
      await row.first().click({ button: 'right' }); want(!await p.getByRole('menuitem', { name: /for everyone|for good/ }).count(), 'A teacher can delete the chat for the learner too.');
      await p.getByRole('menuitem', { name: 'Delete chat', exact: true }).click();
      const ask = p.getByRole('dialog').filter({ hasText: 'Delete the chat with Mia Chan?' }); await ask.getByText('Mia Chan keeps the chat, so its messages can still be reported.', { exact: false }).waitFor(); await axe(p, 'Delete a chat with a learner?');
      await ask.getByRole('button', { name: 'Delete chat' }).click(); await p.waitForFunction((k) => JSON.parse(localStorage.mockfs)['chats/' + k]?.hidden?.teacher1 > 0, d.miaChat);
      await p.goto(BASE + '/people'); await p.locator('.pp-side .pp-row', { hasText: 'Lena Park' }).first().waitFor(); want(!await p.locator('.pp-side .pp-row', { hasText: 'Is this right?' }).count() && !await p.getByText(old).count(), 'The teacher still sees what they deleted.');
      // The learner has everything, writes again, and the teacher sees only the new message.
      await as(s, mia, `/messages?c=${d.miaChat}`); await p.getByText(old).waitFor(); await write(p, 'Can we talk tomorrow?'); await p.locator('.bub', { hasText: 'Can we talk tomorrow?' }).waitFor();
      await as(s, 'teacher1', chat); await p.locator('.bub', { hasText: 'Can we talk tomorrow?' }).waitFor(); await row.first().waitFor(); want(!await p.getByText(old).count(), 'What was deleted came back.');
      // An older page asks our server to delete it for both: nothing goes.
      const said = await p.evaluate(async (chatId) => { const { httpsCallable } = await import('/test/mock/functions.ts'); try { await httpsCallable({}, 'deleteConversation')({ chatId }); return ''; } catch (e) { return e.code; } }, d.miaChat);
      want(/permission-denied/.test(said), 'An older page can still delete it for both.'); await as(s, mia, `/messages?c=${d.miaChat}`); await p.getByText(old).waitFor();
      return quiet(s);
    },
  };
};
void PHONE;
