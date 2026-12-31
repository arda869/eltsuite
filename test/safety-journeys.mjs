// Reporting, blocking, the words we don't allow and agreeing to AI, as people meet them. The server's part is the real
// code (functions/safety, functions/ai/permission.js) on the test database; test/safety-access.mjs has the rules.
import { seedPeople } from './people-seed.mjs';

export const PHONE = { width: 390, height: 844 };
/** Leo writes something unkind in the class group, and Sara (the second learner) reads it. */
export async function seedSafety(p, base) {
  const d = await seedPeople(p, base);
  const more = await p.evaluate(async ({ classId }) => {
    const { doc, setDoc, updateDoc } = await import('/test/mock/firestore.ts');
    const fs = JSON.parse(localStorage.getItem('mockfs')), chat = fs['chats/g-class'], who = chat.members.filter((k) => chat.roles[k] === 'learner'), now = Date.now(), M = 60e3;
    const [leo, sara] = who, uidOf = (id) => Object.entries(fs).find(([k, v]) => /^users\/[^/]+$/.test(k) && v.learnerId === id)?.[0].slice(6);
    const say = (id, by, text, at) => setDoc(doc({}, 'chats', 'g-class', 'msgs', id), { by, name: chat.names[by], role: chat.roles[by], at, text, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] }, blocks: 0, mentions: [], key: {} });
    await say('s1', sara, 'Can I work with Tom?', now - 9 * M);
    await say('s2', leo, 'Don’t work with Tom. His English is bad.', now - 6 * M);
    await updateDoc(doc({}, 'chats', 'g-class'), { createdBy: 'class', lastAt: now - 6 * M, last: { id: 's2', by: leo, name: chat.names[leo], text: 'Don’t work with Tom. His English is bad.', mentions: [] } });
    const dm = 'dm_' + [leo, sara].sort().join('_');
    await setDoc(doc({}, 'chats', dm), { kind: 'dm', title: '', members: [leo, sara], names: { [leo]: chat.names[leo], [sara]: chat.names[sara] }, roles: { [leo]: 'learner', [sara]: 'learner' }, classId, createdBy: leo, at: now - 1e7, lastAt: now - 1e7, seen: {} });
    await updateDoc(doc({}, 'orgs', 'o1'), { adminEmails: ['lena@harbour.example', 'teacher@example.com'] });
    return { leo, sara, leoName: chat.names[leo], saraName: chat.names[sara], leoUid: uidOf(leo), saraUid: uidOf(sara), dm };
  }, d);
  return { ...d, ...more };
}

export const safetyJourneys = ({ session, BASE, axe }) => {
  const want = (ok, say) => { if (!ok) throw Error(say); };
  const quiet = (s, asked = /$^/) => { const other = s.errors.filter((e) => !asked.test(e)); if (other.length) throw Error(other.join('; ')); s.errors.length = 0; return s; };
  const db = (p, path) => p.evaluate((x) => JSON.parse(localStorage.getItem('mockfs'))[x], path);
  const reports = (p) => p.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k]) => /^reports\/[^/]+$/.test(k)).map(([k, v]) => ({ id: k.slice(8), ...v })));
  const as = async (s, uid, to) => { await s.p.evaluate((u) => sessionStorage.setItem('mockuid', u), uid); await s.p.goto(BASE + to); };
  const button = (p, name) => p.getByRole('button', { name, exact: true });
  const row = (p, name) => p.getByRole('menuitem', { name, exact: true });
  const menuOf = async (p, id) => { await p.locator(`[data-mid="${id}"]`).click({ button: 'right' }); };
  const box = (p) => p.locator('.chat-editor .ProseMirror').last();
  const write = async (p, text) => { await box(p).click(); await p.keyboard.type(text); await button(p, 'Send').click(); };
  const refuse = (p) => p.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'batch', path: 'chats/', count: 1, code: 'permission-denied' }])));

  return {
    'Report: a learner reports a message, the admins answer it, and the learner hears the result': async (b) => {
      const s = await session(b), p = s.p, d = await seedSafety(p, BASE), leo = d.leoName.split(' ')[0];
      await as(s, d.saraUid, '/messages?c=g-class');
      await p.getByText('His English is bad.').last().waitFor();
      // Your own message has no Report; someone else's has, from its menu and with the keyboard.
      await menuOf(p, 's1'); await row(p, 'Delete').waitFor(); want(!await row(p, 'Report this message…').count(), 'Your own message can be reported.'); await p.keyboard.press('Escape');
      await menuOf(p, 's2'); await row(p, 'Report this message…').click();
      const win = p.getByRole('dialog', { name: 'Report this message' }); await win.waitFor();
      await win.getByText(`Your report goes to your teacher and Harbour School. ${leo} doesn’t see it.`).waitFor();
      want(await win.getByRole('button', { name: 'Send', exact: true }).isDisabled(), 'It can be sent before a reason is chosen.');
      await axe(p, 'Reporting a message');
      await win.getByRole('radio', { name: 'Unkind or scary' }).focus(); await p.keyboard.press('Space');
      await win.getByRole('textbox').fill('He says this every day.');
      await win.getByRole('button', { name: 'Send', exact: true }).click();
      const done = p.getByRole('dialog', { name: 'Your report is sent' }); await done.getByText('Thank you. Your report is with your teacher and Harbour School.').waitFor(); await done.getByText('Tell somebody you trust now.').waitFor(); await done.getByText('call your local emergency number', { exact: false }).waitFor();
      await axe(p, 'A report is sent'); await done.getByRole('button', { name: 'Close' }).last().click();
      const [r] = await reports(p);
      want(r.org === 'o1' && !r.suite && r.about.key === d.leo && r.by.key === d.sara && r.note === 'He says this every day.', 'The report is not the school’s: ' + JSON.stringify(r).slice(0, 300));
      want(r.copy.length === 3 && r.copy[2].target && r.copy[2].text.includes('Tom') && r.copy[1].text === 'Can I work with Tom?', 'The copy hasn’t the message and the two before it.');
      // Leo is told nothing; the class's teacher reads it, from the notice above the chats.
      await as(s, d.leoUid, '/messages'); await p.locator('.pp-row').first().waitFor(); want(!await p.locator('.rn-one').count(), 'The reported person was told.');
      await as(s, 'teacher1', '/people'); await p.locator('.rn-one', { hasText: 'There is a report about a learner in your class.' }).waitFor(); await axe(p, 'A notice about a report');
      await button(p, 'Read the report').click(); const mine = p.getByRole('dialog', { name: 'Reports from your classes' }); await mine.getByText('Unkind or threatening').waitFor(); await axe(p, 'Reports from your classes'); await p.keyboard.press('Escape'); await mine.waitFor({ state: 'detached' });
      // The admins read it, on a phone too, where the email leads.
      await p.setViewportSize(PHONE); await p.goto(`${BASE}/org-admin?org=o1&tab=reports`);
      const one = p.locator('.rq-one'); await one.getByText('Unkind or threatening').waitFor(); await one.getByText('Can I work with Tom?').waitFor();
      want(await one.locator('.btn.primary').count() === 1, 'There is more than one main button.');
      want(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'The reports are wider than the phone.');
      await axe(p, 'Reports on a phone'); await p.setViewportSize({ width: 1300, height: 900 }); await axe(p, 'Reports');
      await one.getByRole('button', { name: 'Take the message down' }).click();
      const ask = p.getByRole('dialog').filter({ hasText: 'Take this message down?' }); await ask.getByText('You can’t undo this.').waitFor(); await ask.getByRole('button', { name: 'Take the message down' }).click();
      // Taking the message down doesn't close the report: closing asks what was done (test/safer-chats.mjs).
      await one.locator('.rq-state', { hasText: 'Message taken down' }).waitFor(); want(await p.getByRole('button', { name: /^To answer/ }).count(), 'The report left the ones to answer.');
      const m = await db(p, 'chats/g-class/msgs/s2'); want(m.deleted && m.takenDown && !m.text && !m.content, 'The message is still there.'); want((await db(p, 'chats/g-class')).last.text === 'Message taken down', 'The list still shows the words.');
      // Leo can't write for a week.
      await one.getByRole('button', { name: `Stop ${leo} writing` }).click(); await p.getByRole('menuitem', { name: 'For 7 days' }).click();
      await p.getByRole('dialog').getByRole('button', { name: `Stop ${leo} writing` }).click(); await one.getByRole('button', { name: `Let ${leo} write again` }).waitFor();
      await as(s, d.leoUid, '/messages?c=g-class'); await p.locator('.chat-shut', { hasText: 'You can’t write to people until' }).waitFor(); await p.getByText('This message was taken down').waitFor(); want(!await box(p).count(), 'There is still a writing box.');
      await axe(p, 'Stopped from writing');
      // Sara hears how it ended, and closes the notice.
      await as(s, d.saraUid, '/messages'); const news = p.locator('.rn-one', { hasText: 'We read your report. We took the message down.' }); await news.waitFor();
      await news.getByRole('button', { name: 'Close this notice' }).click(); await news.waitFor({ state: 'detached' });
      return quiet(s);
    },
    'Report: a person, a discussion post and a call, and a report about an admin goes to the ELT Suite team': async (b) => {
      const s = await session(b), p = s.p, d = await seedSafety(p, BASE), leo = d.leoName.split(' ')[0];
      // The teacher runs the school here, so a learner's report about them goes past the school.
      await as(s, d.saraUid, '/messages?c=g-class'); await p.locator('[data-mid="g-class-1"]').waitFor();
      await menuOf(p, 'g-class-1'); await row(p, 'Report this message…').click();
      let win = p.getByRole('dialog', { name: 'Report this message' }); await win.getByText('Your report goes to the ELT Suite team.').waitFor(); want(!await win.getByRole('checkbox').count(), 'A learner can block their own teacher.');
      await win.getByRole('button', { name: 'Cancel' }).click();
      // A person, from the chat's More menu.
      await p.goto(`${BASE}/messages?c=${d.dm}`); await button(p, 'More').last().click(); await row(p, `Report ${leo}…`).click();
      win = p.getByRole('dialog', { name: `Report ${d.leoName}` }); await win.getByRole('radio').last().check(); await win.getByRole('button', { name: 'Send', exact: true }).click();
      await p.getByRole('dialog', { name: 'Your report is sent' }).getByRole('button', { name: 'Close' }).last().click();
      // A post in the class discussion.
      await p.evaluate(async ({ classId, leo, leoUid, leoName }) => {
        const { doc, setDoc, updateDoc } = await import('/test/mock/firestore.ts');
        await updateDoc(doc({}, 'classes', classId), { discussion: { on: true, learnersStart: true, approval: false, muted: [] } });
        await setDoc(doc({}, 'classes', classId, 'threads', 'th1'), { title: 'Your weekend', body: 'What did you do?', by: leoUid, byName: leoName, learnerId: leo, teacher: false, at: Date.now() - 6e5, lastAt: Date.now() - 6e5, approved: true, hidden: false, replyCount: 0, reactions: {} });
      }, d);
      await p.goto(`${BASE}/discuss/th1`); const open = p.getByRole('button', { name: 'More for this discussion' });
      await open.or(p.getByText('Your weekend')).first().waitFor(); if (!await open.count()) await p.getByText('Your weekend').first().click();
      await open.click(); await row(p, 'Report this post…').click();
      win = p.getByRole('dialog', { name: 'Report this post' }); await win.getByRole('radio').first().check(); await win.getByRole('button', { name: 'Send', exact: true }).click(); await p.getByRole('dialog', { name: 'Your report is sent' }).waitFor();
      want((await reports(p)).map((r) => r.kind).sort().join() === 'person,post', 'Both reports are there.');
      // A call, from its card in the chat.
      await p.evaluate(async ({ dm, leo, leoName }) => { const { doc, setDoc, updateDoc } = await import('/test/mock/firestore.ts'), at = Date.now() - 6e4; await setDoc(doc({}, 'chats', dm, 'msgs', 'call1'), { by: leo, name: leoName, role: 'learner', at, text: 'Started a video call', call: { kind: 'video', at }, content: null, blocks: 0, mentions: [], key: {} }); await updateDoc(doc({}, 'chats', dm), { lastAt: at, last: { id: 'call1', by: leo, name: leoName, text: 'Started a video call', mentions: [] } }); }, d);
      await p.goto(`${BASE}/messages?c=${d.dm}`); await p.locator('[data-mid="call1"]').waitFor(); await menuOf(p, 'call1'); await row(p, 'Report this call…').click();
      await p.getByRole('dialog', { name: 'Report this call' }).waitFor(); await axe(p, 'Reporting a call');
      return quiet(s);
    },
    'Block: two people can’t write to each other, group messages are folded, and Settings has Unblock': async (b) => {
      const s = await session(b), p = s.p, d = await seedSafety(p, BASE), leo = d.leoName.split(' ')[0];
      await as(s, d.saraUid, `/messages?c=${d.dm}`); await button(p, 'More').last().click(); await row(p, `Block ${leo}…`).click();
      const ask = p.getByRole('dialog').filter({ hasText: `Block ${d.leoName}?` }); await ask.getByText(`${leo} isn’t told.`, { exact: false }).waitFor(); await axe(p, 'Block someone?'); await ask.getByRole('button', { name: 'Block', exact: true }).click();
      const shut = p.locator('.chat-shut'); await shut.getByText(`You blocked ${d.leoName}. You can’t write to each other.`).waitFor(); want(!await box(p).count(), 'There is still a writing box.'); want(!await p.locator('.chat-head button[aria-label="Video call"]').count(), 'They can still be called.');
      await axe(p, 'A chat with someone blocked');
      // In the group their words are folded, in the list too, and nothing says so to Leo.
      await p.goto(`${BASE}/messages?c=g-class`); await p.locator('.bub-fold').first().waitFor(); want(!await p.getByText('His English is bad.').count(), 'The words are still on the page.');
      await p.locator('.pp-row', { hasText: 'A message from someone you blocked' }).waitFor(); await axe(p, 'A folded message');
      await p.locator('[data-mid="s2"]').getByRole('button', { name: 'Show' }).click(); await p.locator('[data-mid="s2"]', { hasText: 'His English is bad.' }).waitFor();
      // Leo writes, and is told only that he can't write to Sara just now. His words come back.
      await as(s, d.leoUid, `/messages?c=${d.dm}`); await box(p).waitFor(); await refuse(p); await write(p, 'Why?');
      await p.getByText(`You can’t write to ${d.saraName.split(' ')[0]} just now. Your message is still here.`).waitFor(); want((await box(p).innerText()).includes('Why?'), 'What he wrote is gone.'); want(!(await p.locator('body').innerText()).match(/blocked/i), 'He was told about the block.');
      quiet(s, /permission-denied/);
      // A learner's own teacher can't be blocked.
      await p.goto(`${BASE}/messages?c=${['dm', ...['teacher1', d.leo].sort()].join('_')}`);
      // Unblock, in Settings.
      await as(s, d.saraUid, '/settings#set-messages'); const line = p.locator('.set-blocked'); await line.getByText(d.leoName).waitFor(); await axe(p, 'Blocked people in Settings');
      await line.getByRole('button', { name: `Unblock ${d.leoName}` }).click(); await line.getByText('No one.', { exact: false }).waitFor(); want(!await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).some((k) => /^(blocks|blockedPairs)\//.test(k))), 'Something of the block is still kept.');
      return quiet(s);
    },
    'Words we don’t allow: the message stays with its writer, says why, and the list never comes to the page': async (b) => {
      const s = await session(b, { owner: true }), p = s.p, d = await seedSafety(p, BASE);
      await p.evaluate(() => { const a = JSON.parse(localStorage.getItem('mockauth')); a.teacher1.email = 'ardanurioglu@gmail.com'; localStorage.setItem('mockauth', JSON.stringify(a)); });
      await p.goto(`${BASE}/admin?tab=reports`); const list = p.locator('.hq-panel', { hasText: 'Words we don’t allow' }); await list.getByText('The list is empty').waitFor(); const none = p.getByText('so no message is stopped yet'); await none.waitFor(); await axe(p, 'Reports with no list');
      await list.getByRole('textbox').fill('wobblefish\nsilly sausage'); await list.getByRole('button', { name: 'Add to the list' }).click(); await list.getByText('2 words on the list').waitFor(); await none.waitFor({ state: 'detached' }); want(!await list.getByRole('textbox').inputValue(), 'The words are still in the box.');
      want(!(await p.locator('body').innerText()).includes('wobblefish'), 'A word is shown.'); await axe(p, 'Super Admin: Reports');
      await as(s, d.saraUid, '/messages?c=g-class'); await box(p).waitFor(); await refuse(p); await write(p, 'You are a wobblefish');
      await p.getByText('This message has words we don’t allow. Change the message and send it again.').waitFor(); want((await box(p).innerText()).includes('You are a wobblefish'), 'The words didn’t come back.');
      await axe(p, 'A message that wasn’t sent'); quiet(s, /permission-denied/);
      await box(p).click(); await p.keyboard.press('Control+A'); await p.keyboard.type('Can we talk about fish?'); await button(p, 'Send').click(); await p.locator('.bub.mine', { hasText: 'Can we talk about fish?' }).waitFor(); want(!await p.getByText('words we don’t allow').count(), 'The notice stayed.');
      return quiet(s);
    },
    'AI: asked once before anything is sent, Not now leaves the rest working, and Settings changes the answer': async (b) => {
      const s = await session(b), p = s.p, d = await seedPeople(p, BASE); await p.evaluate(() => { localStorage.setItem('mockAiAsk', 'on'); for (const k of ['mockfs']) { const fs = JSON.parse(localStorage.getItem(k)); for (const x of Object.keys(fs)) if (x.startsWith('aiAgreements/')) delete fs[x]; localStorage.setItem(k, JSON.stringify(fs)); } });
      const calls = () => p.evaluate(() => (window.__liveCalls ?? []).filter((c) => c.name === 'flashcardDrafts').length), win = p.getByRole('dialog', { name: 'Before you use AI' });
      const ask = () => p.evaluate(async () => { const { aiCallable } = await import('/src/lib/aiYes.ts'); return aiCallable('flashcardDrafts')({ requestId: 'x', words: ['cat'] }).then(() => 'ran', (e) => (/Nothing was sent/.test(e.message) ? 'not sent' : 'ran')); });
      await p.goto(`${BASE}/settings#set-ai`); const toggle = p.getByRole('switch', { name: 'Use AI with my work' }); await toggle.waitFor(); want(await toggle.getAttribute('aria-checked') === 'false', 'It says yes before anybody was asked.'); await axe(p, 'AI in Settings');
      // Not now: the job isn't done, and the page says nothing was sent.
      let went = ask(); await win.waitFor(); for (const c of ['OpenAI', 'Google', 'Anthropic', 'ElevenLabs', 'Microsoft']) want((await win.innerText()).includes(c), `${c} isn’t named.`); await axe(p, 'Before you use AI');
      await win.getByRole('button', { name: 'Not now' }).click(); want(await went === 'not sent', 'The job ran without a yes.'); want((await db(p, 'aiAgreements/teacher1')).answer === 'later', 'The answer isn’t kept.');
      // Agree: the job that asked goes on, and nobody is asked again.
      went = ask(); await win.waitFor(); await win.getByRole('button', { name: 'Agree' }).click(); want(await went === 'ran', 'Agree didn’t carry on.'); want(await toggle.getAttribute('aria-checked') === 'true', 'Settings doesn’t say yes.');
      want(await ask() === 'ran' && !await win.count(), 'They were asked twice.'); await toggle.click(); await p.waitForFunction(() => JSON.parse(localStorage.getItem('mockfs'))['aiAgreements/teacher1'].answer === 'later');
      // A learner is never asked. While their teacher hasn't agreed, nothing is sent; once the teacher has, they are told once.
      await p.setViewportSize(PHONE); const mia = await p.evaluate((id) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k, v]) => /^users\/[^/]+$/.test(k) && v.learnerId === id)[0].slice(6), d.mia);
      const line = () => p.evaluate(async () => { const { aiCallable } = await import('/src/lib/aiYes.ts'); return aiCallable('flashcardDrafts')({ requestId: 'x', words: ['cat'] }).then(() => 'ran', (e) => (/^AI is off/.test(e.message) ? e.message : 'ran')); });
      await as(s, mia, '/messages'); await p.locator('.pp-row').first().waitFor(); want(await line() === 'AI is off in your class. You can do the rest.', 'The learner’s words went without the teacher’s yes.'); want(!await p.getByRole('button', { name: 'Agree' }).count(), 'A learner is asked to agree.');
      await p.evaluate(async () => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'aiAgreements', 'teacher1'), { answer: 'yes', v: 1 }); });
      went = line(); const told = p.getByRole('dialog', { name: 'AI can help you here' }); await told.getByText('AI is a computer. It is not a person.').waitFor(); want(!await p.getByRole('button', { name: /Agree|Not now/ }).count(), 'A learner is asked to agree.'); await axe(p, 'AI can help you here'); await told.getByRole('button', { name: 'Go on' }).click();
      want(await went === 'ran', 'It didn’t go on.'); want((await db(p, `aiAgreements/${mia}`)).answer === 'told' && await line() === 'ran' && !await told.count(), 'The learner is told twice.');
      await p.goto(`${BASE}/settings#set-ai`); const off = p.getByRole('switch', { name: 'AI can help me' }); await off.waitFor(); want(await off.getAttribute('aria-checked') === 'true', 'Settings says AI is off.'); await off.click(); await p.waitForFunction((u) => JSON.parse(localStorage.getItem('mockfs'))[`aiAgreements/${u}`].answer === 'later', mia); want(/^AI is off for you/.test(await line()), 'Off isn’t kept.');
      void calls;
      return quiet(s);
    },
    'AI: a voice note is sent either way, and its words only after a yes': async (b) => {
      const { speakingMic } = await import('./voice-mic.mjs');
      const s = await session(b), p = s.p; await p.addInitScript(speakingMic); const d = await seedPeople(p, BASE); await p.evaluate(() => localStorage.setItem('mockAiAsk', 'on'));
      await p.goto(`${BASE}/people?c=${d.miaChat}`);
      const note = async () => { await button(p, 'Record a voice note').click(); await button(p, 'Pause').waitFor(); await p.waitForTimeout(1800); await button(p, 'Send').click(); };
      await note(); const win = p.getByRole('dialog', { name: 'Write down your voice notes?' }); await win.getByText('Your voice note is sent either way.').waitFor(); await axe(p, 'Write down your voice notes?');
      await win.getByRole('button', { name: 'Not now' }).click(); await p.locator('.vn').first().waitFor();
      await p.waitForFunction(() => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, v]) => /^chats\/[^/]+\/voice\//.test(k) && v.state === 'off'));
      // Asked once: the next one goes without a window.
      await note(); await p.waitForFunction(() => document.querySelectorAll('.vn').length === 2); want(!await win.count(), 'They were asked again.');
      return quiet(s);
    },
  };
};
