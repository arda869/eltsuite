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
    'Safer reports: closing asks what was done, and a report is kept, downloaded and opened again': async (b) => {
      const s = await session(b, { viewport: { width: 1300, height: 900 } }), p = s.p, d = await seedSafety(p, BASE), home = `${BASE}/org-admin?org=o1&tab=reports`;
      await as(s, d.saraUid, '/messages?c=g-class'); await p.locator('[data-mid="s2"]').click({ button: 'right' }); await p.getByRole('menuitem', { name: 'Report this message…' }).click();
      const win = p.getByRole('dialog', { name: 'Report this message' }); await win.getByText('Your report goes to', { exact: false }).waitFor(); await win.getByText('Unkind or scary').click(); await win.getByRole('button', { name: 'Send', exact: true }).click(); await p.getByRole('dialog', { name: 'Your report is sent' }).waitFor();
      await as(s, 'teacher1', '/org-admin?org=o1&tab=reports'); const one = p.locator('.rq-one'), state = one.locator('.rq-state'), saved = () => p.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).find(([k]) => /^reports\/[^/]+$/.test(k))[1]);
      const close = p.getByRole('dialog', { name: 'Close this report' }), closing = async () => { await one.getByRole('button', { name: 'Close the report…' }).click(); await close.waitFor(); };
      await one.waitFor(); await closing(); const go = close.getByRole('button', { name: 'Close the report' });
      want(await go.isDisabled(), 'A report closes without a note.'); await close.getByRole('textbox').fill('   '); want(await go.isDisabled(), 'Spaces are enough for a note.');
      await close.getByText('Everyone who reads this report sees your note, with your name.', { exact: false }).waitFor(); await axe(p, 'Closing a report'); await close.getByRole('textbox').fill('I talked to both learners.'); await go.click(); await close.waitFor({ state: 'detached' });
      await p.getByText('No reports to answer').waitFor(); await p.getByRole('button', { name: /^Closed/ }).click(); await one.getByText('Closed the report: “I talked to both learners.”').waitFor(); want(await state.innerText() === 'Closed', 'A closed report doesn’t say so.');
      await one.getByText(/^If you don’t, we delete the report on \d/).waitFor(); await axe(p, 'A closed report');
      // Kept by hand; then not, which asks only when ninety days have gone.
      const keep = one.getByRole('checkbox', { name: 'Keep this report' }); await keep.click(); await one.getByText('The report stays until you turn this off.').waitFor(); want((await saved()).closedAt === null, 'A kept report still has a day to go.');
      await p.evaluate(() => { const fs = JSON.parse(localStorage.mockfs), k = Object.keys(fs).find((x) => /^reports\/[^/]+$/.test(x)); fs[k].closedOn -= 100 * 864e5; localStorage.mockfs = JSON.stringify(fs); }); await p.goto(home); await p.getByRole('button', { name: /^Closed/ }).click();
      await keep.click(); await p.getByText('It was closed more than 90 days ago, so we delete the report now.', { exact: false }).waitFor(); await p.getByRole('button', { name: 'Keep the report' }).click(); want((await saved()).kept, 'The report isn’t kept.');
      // As a file with pages, never a table alone.
      await one.getByRole('button', { name: 'Download' }).click(); want(!await p.getByText('CSV').count(), 'A report downloads as a table.');
      const [file] = await Promise.all([p.waitForEvent('download'), p.getByRole('menuitem', { name: /Word/ }).click()]); want(/Report about .*\.docx$/.test(file.suggestedFilename()), 'The file’s name is ' + file.suggestedFilename());
      // Opened again, on a phone too.
      await p.setViewportSize(PHONE); await one.getByRole('button', { name: 'Open the report again' }).click(); await p.getByRole('button', { name: /^To answer/ }).click(); await one.getByText('Opened the report again').waitFor(); want(await state.innerText() === 'Open again', 'It doesn’t say that it was opened again.');
      want(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'The report is wider than the phone.'); await closing(); await axe(p, 'Closing a report on a phone'); await p.keyboard.press('Escape');
      // The learner reported hears nothing; the one who sent it never sees the note.
      await as(s, d.leoUid, '/messages'); await p.locator('.pp-row').first().waitFor(); want(!await p.locator('.rn-one').count(), 'The reported person was told.');
      await as(s, d.saraUid, '/messages'); await p.locator('.rn-one').waitFor(); want(!await p.getByText('I talked to both learners').count(), 'The reporter sees the note.');
      return quiet(s);
    },
    'Safer deletes: a message that a learner changed and deleted can still be reported, and the report shows what it said': async (b) => {
      const s = await session(b, { viewport: { width: 1300, height: 900 } }), p = s.p, d = await seedSafety(p, BASE), leo = d.leoName, mid = '[data-mid="s2"]', open = async (name) => { await p.locator(mid).click({ button: 'right' }); await p.getByRole('menuitem', { name, exact: true }).click(); };
      const fs = () => p.evaluate(() => JSON.parse(localStorage.mockfs)), LINE = 'Message deleted. We keep a hidden copy for 30 days. Nobody reads the copy unless there is a report.';
      // Leo changes the message, then deletes it. A short line says what we keep.
      await as(s, d.leoUid, '/messages?c=g-class'); await p.locator(mid).waitFor(); await open('Edit'); await p.waitForFunction(() => [...document.querySelectorAll('.chat-editor .ProseMirror')].at(-1)?.textContent.includes('Tom'));
      await box(p).click(); await p.keyboard.press('Control+a'); await p.keyboard.type('Tom is slow.'); await p.keyboard.press('Enter'); await p.locator(mid, { hasText: 'Tom is slow.' }).waitFor();
      await open('Delete'); await p.getByText(LINE, { exact: true }).waitFor(); await axe(p, 'A message is deleted');
      // Undo brings the message back; then it goes.
      await button(p, 'Undo').click(); await p.locator(mid, { hasText: 'Tom is slow.' }).waitFor(); await open('Delete'); await p.locator(mid, { hasText: 'Message deleted' }).waitFor(); await p.waitForFunction(() => JSON.parse(localStorage.mockfs)['chats/g-class/keptMsgs/s2_3']);
      await p.locator(mid).click({ button: 'right' }); want(!await p.getByRole('menuitem', { name: /Report/ }).count(), 'Leo can report a message of his own.'); await p.keyboard.press('Escape');
      // Sara can’t see the words, and can still report the message: with the keyboard here.
      await as(s, d.saraUid, '/messages?c=g-class'); const gone = p.locator(mid); await gone.getByText('Message deleted').waitFor(); want(!await p.getByText('Tom is slow.').count(), 'The words are still on the page.');
      await gone.getByRole('button', { name: 'More' }).last().focus(); await p.keyboard.press('Enter'); await p.getByRole('menuitem', { name: 'Report this message…', exact: true }).waitFor(); want(await p.getByRole('menuitem').count() === 1, 'A deleted message has other rows than Report.'); await axe(p, 'The menu of a deleted message'); await p.keyboard.press('Enter');
      const win = p.getByRole('dialog', { name: 'Report this message' }); await win.getByText('Your report goes to', { exact: false }).waitFor(); await win.getByText('Unkind or scary').click(); await win.getByRole('button', { name: 'Send', exact: true }).click(); await p.getByRole('dialog', { name: 'Your report is sent' }).waitFor();
      // The people who answer reports read what the message said, each time.
      await as(s, 'teacher1', '/org-admin?org=o1&tab=reports'); const one = p.locator('.rq-one'), lines = one.locator('.rq-copy li'); await one.waitFor();
      await lines.filter({ hasText: 'His English is bad.' }).getByText(/^Before it was changed, /).waitFor(); await lines.filter({ hasText: 'Tom is slow.' }).getByText(new RegExp(`^Deleted by ${leo}, `)).waitFor();
      want(await lines.filter({ hasText: 'Tom is slow.' }).count() === 1, 'The message that came back with Undo is there twice.'); await axe(p, 'A report about a deleted message');
      const [file] = await Promise.all([p.waitForEvent('download'), one.getByRole('button', { name: 'Download' }).click().then(() => p.getByRole('menuitem', { name: /Word/ }).click())]); want(/\.docx$/.test(file.suggestedFilename()), 'The report doesn’t download.');
      // On a phone, holding or tapping the message has Report too.
      await p.setViewportSize(PHONE); await as(s, d.saraUid, '/messages?c=g-class'); await gone.getByText('Message deleted').waitFor(); await axe(p, 'A deleted message on a phone');
      want(Object.keys(await fs()).filter((k) => k.startsWith('chats/g-class/keptMsgs/')).length === 3, 'The copies aren’t one for each change.');
      return quiet(s);
    },
    'Safer reports: a learner who reports something serious sees where to get help, before and after sending': async (b) => {
      const s = await session(b), p = s.p, d = await seedSafety(p, BASE);
      // The demo class is for adults (“somebody you trust”, in test/safety-journeys.mjs). With no age known, it’s an adult.
      await p.evaluate((k) => { const fs = JSON.parse(localStorage.mockfs); delete fs['classes/' + k].learningProfile; delete fs['classes/' + k].ages; localStorage.mockfs = JSON.stringify(fs); }, d.classId);
      await as(s, d.saraUid, '/messages?c=g-class'); await p.locator('[data-mid="s2"]').waitFor(); const win = p.getByRole('dialog', { name: 'Report this message' }), help = win.locator('.rpw-help');
      const start = async () => { await p.locator('[data-mid="s2"]').click({ button: 'right' }); await p.getByRole('menuitem', { name: 'Report this message…' }).click(); await win.getByText('Your report goes to your teacher and Harbour School.', { exact: false }).waitFor(); };
      await start(); await p.setViewportSize(PHONE);
      for (const [reason, on] of [['Rude', false], ['They want to meet me', true], ['Something else', false], ['Unkind or scary', true], ['Asks about private things', true], ['I’m worried about someone', true]]) { await win.getByText(reason, { exact: true }).click(); want(await help.count() === (on ? 1 : 0), `${reason}: help ${on ? 'is missing' : 'shows'}.`); }
      await help.getByText('If you are in danger, call your local emergency number.', { exact: false }).waitFor(); want(!/\d/.test(await help.innerText()), 'There is a phone number or a time in the help.'); await win.getByText('Who are you worried about? What happened?').waitFor(); await axe(p, 'Reporting something serious');
      want(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'The window is wider than the phone.');
      await win.getByRole('button', { name: 'Send', exact: true }).click(); const done = p.getByRole('dialog', { name: 'Your report is sent' }); await done.getByText('Your report is with your teacher and Harbour School. They will read your report.', { exact: false }).waitFor(); await done.locator('.rpw-help').getByText('Tell an adult you trust now.').waitFor(); await axe(p, 'A serious report is sent'); await p.keyboard.press('Escape');
      want(await p.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, v]) => /^reports\/[^/]+$/.test(k) && v.reason === 'worried')), 'The reason isn’t saved.');
      return quiet(s);
    },
  };
};
