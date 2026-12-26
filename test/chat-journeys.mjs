// Chats and the class discussion, as a teacher and as a learner: the cursor is where the person writes next, and what
// is said about people is true.
import { seedPeople } from './people-seed.mjs';

export const chatJourneys = ({ session, BASE }) => {
  const want = (ok, say) => { if (!ok) throw Error(say); };
  const quiet = (s) => { if (s.errors.length) throw Error(s.errors.join('; ')); return s; };
  const change = (p, path, data) => p.evaluate(async ([path, data]) => {
    const { arrayRemove, doc, updateDoc } = await import('/test/mock/firestore.ts');
    if (data.leaves) data = { members: arrayRemove(data.leaves) };
    await updateDoc(doc({}, ...path.split('/')), data);
  }, [path, data]);
  const asMia = async (p) => {
    await p.goto(`${BASE}/dev.html?as=Mia`);
    await p.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 30000 });
  };

  return {
    'A chat they open has the cursor in its message box, and so has a message they edit': async (b) => {
      const s = await session(b), d = await seedPeople(s.p, BASE), p = s.p;
      const box = p.locator('.pp-main .chat-editor .ProseMirror');
      const typed = async (words, where, whole = words) => {
        const at = p.url();
        await p.waitForFunction(() => document.activeElement?.matches('.chat-editor .ProseMirror'), null, { timeout: 6000 }).catch(() => { throw Error(`${where}: the cursor is not in the message box.`); });
        await p.keyboard.type(words);
        want(p.url() === at && (await box.innerText()).trim() === whole, `${where}: the box has “${await box.innerText()}” at ${p.url()}`);
        await box.fill('');
      };
      await p.goto(`${BASE}/people`);
      await p.getByRole('option', { name: /Lena Park/ }).first().click(); await typed('great, thanks', 'A person in the list');
      await p.getByRole('searchbox').first().fill('Mia'); await p.getByRole('option', { name: /Mia Chan/ }).first().click(); await typed('great, thanks', 'A person looked for');
      await p.getByRole('button', { name: 'New', exact: true }).click(); await p.getByRole('menuitem', { name: 'New chat', exact: true }).click();
      await p.getByRole('dialog', { name: 'New chat' }).getByText('Tomás Rivera').first().click();
      await p.locator('.chat-head', { hasText: 'Tomás' }).waitFor(); await typed('great, thanks', 'New chat');
      // Edit: after the words that are there.
      await box.fill('See you at nine'); await p.keyboard.press('Enter');
      const sent = p.locator('.bub', { hasText: 'See you at nine' }); await sent.waitFor(); await sent.hover();
      await sent.getByRole('button', { name: 'More', exact: true }).click(); await p.getByRole('menuitem', { name: 'Edit', exact: true }).click();
      await p.locator('.chat-replying', { hasText: 'Editing your message' }).waitFor();
      await p.waitForFunction(() => document.activeElement?.matches('.chat-editor .ProseMirror'), null, { timeout: 6000 }).catch(() => { throw Error('Edit: the cursor is not in the message box.'); });
      await p.keyboard.type('.'); want((await box.innerText()).trim() === 'See you at nine.', `Edit: the cursor was not at the end: ${await box.innerText()}`);
      await p.keyboard.press('Enter'); await p.locator('.bub', { hasText: 'edited' }).waitFor();
      // “edited” and the time are clear of the words, after a reload too, here and in the small window.
      const clear = (at) => p.locator('.bub', { hasText: 'edited' }).last().evaluate((el, at) => {
        const text = document.createRange(); text.selectNodeContents(el.querySelector('.bub-doc p span') ?? el.querySelector('.bub-doc p'));
        const m = el.querySelector('.bub-meta').getBoundingClientRect();
        const over = [...text.getClientRects()].some((r) => r.right > m.left && r.left < m.right && r.bottom > m.top + 1 && r.top < m.bottom - 1);
        return over ? `${at}: “edited” and the time are printed over the words.` : '';
      }, at);
      await p.reload(); await p.locator('.bub', { hasText: 'edited' }).waitFor();
      const over = await clear('In People'); want(!over, over);
      // One that was open as the page loaded leaves the cursor alone.
      await p.waitForTimeout(1200); want(!await box.evaluate((el) => el === document.activeElement), 'A chat put back by a reload took the cursor.');
      // Typing somewhere else as a chat opens: the cursor stays there.
      await p.getByRole('option', { name: /Lena Park/ }).first().click(); await p.getByRole('searchbox').first().focus(); await p.waitForTimeout(700);
      // (either is right for a click followed at once by another field, but not a cursor that jumps away later)
      await p.getByRole('searchbox').first().focus(); await p.waitForTimeout(700);
      want(await p.getByRole('searchbox').first().evaluate((el) => el === document.activeElement), 'The chat took the cursor from the search box.');
      // A message arriving takes nothing.
      await p.goto(`${BASE}/`); await p.locator('.suite-topbar .msgs-btn').click();
      await p.getByRole('searchbox', { name: 'Find a person or a group' }).waitFor(); await p.keyboard.type('Tom'); await p.waitForTimeout(300); await p.keyboard.press('Enter');
      const small = p.locator('.dock-win .chat-editor .ProseMirror'); await small.waitFor();
      await p.waitForFunction(() => document.activeElement?.matches('.dock-win .chat-editor .ProseMirror')); await p.keyboard.type('great, thanks');
      want(new URL(p.url()).pathname === '/' && (await small.innerText()).trim() === 'great, thanks', 'The small window: ' + p.url());
      const overSmall = await clear('In the small window'); want(!overSmall, overSmall);
      // A picture in a message is only the picture.
      await p.locator('.dock-win').getByRole('button', { name: 'Add', exact: true }).click(); await p.getByRole('menuitem', { name: 'Picture…', exact: true }).click();
      const pictures = p.getByRole('dialog', { name: 'Add pictures', exact: true }).first(); await pictures.waitFor();
      want(!await pictures.getByRole('radiogroup', { name: /^(Size|Label in the corner)$/ }).count() && !await pictures.getByRole('textbox', { name: 'Caption' }).count(), 'The picture window in a chat asks for a size, a label or a caption.');
      void d; return quiet(s);
    },
    'A group is named after who is in it now, leaving says who can add you again, and a message taken back leaves nothing': async (b) => {
      const s = await session(b), d = await seedPeople(s.p, BASE), p = s.p;
      await p.goto(`${BASE}/people`);
      await p.getByRole('button', { name: 'New', exact: true }).click(); await p.getByRole('menuitem', { name: 'New group', exact: true }).click();
      const make = p.getByRole('dialog', { name: 'New group' });
      await make.getByText('Tomás Rivera').first().click(); await make.getByText('Lena Park').first().click(); await make.getByRole('button', { name: 'Start the group' }).click();
      await p.waitForURL(/[?&]c=/); const id = new URL(p.url()).searchParams.get('c'), name = p.locator('.chat-head-t b');
      const called = async (words) => name.filter({ hasText: new RegExp(`^${words}$`) }).waitFor({ timeout: 5000 }).catch(async () => { throw Error(`The group is called “${await name.innerText()}”, not “${words}”.`); });
      const first = await name.innerText(); want(/Tomás/.test(first) && /Lena/.test(first), 'A new group is called ' + first);
      await change(p, 'chats/' + id, { leaves: 't-lena' }); await called(first.replace(', Lena', '').replace('Lena, ', ''));
      const leave = async () => { await p.locator('.pp-leave').click(); const w = p.getByRole('dialog').last(), t = await w.innerText(); await w.getByRole('button', { name: 'Cancel' }).click(); await w.waitFor({ state: 'detached' }); return t; };
      want(/Only you can add people to it, so once you leave nobody can add you/.test(await leave()), 'Leaving a group you made: ' + await leave());
      await change(p, 'chats/' + id, { title: 'Arda, Tomás and co' }); await called('Arda, Tomás and co');
      await change(p, 'chats/' + id, { createdBy: 't-tomas' }); want(/Only Tomás can add you again/.test(await leave()), 'Leaving a colleague’s group: ' + await leave());
      await change(p, 'chats/' + id, { createdBy: 't-lena' }); want(/nobody can add you again/.test(await leave()), 'Leaving when its maker has gone: ' + await leave());

      // Mia takes back her only new message: nothing is waiting, and neither its quoted line nor its reaction shows.
      await p.goto(`${BASE}/people`);
      const badge = p.locator('.suite-topbar .pml .icon-badge'); await badge.waitFor(); const had = Number(await badge.innerText());
      const gone = { deleted: true, text: '', content: null, reactions: { thumbsup: ['teacher1'] }, replyTo: { id: 'x', name: 'Arda', text: 'Your survey questions' } };
      const mine = `chats/${d.miaChat}/msgs/${d.miaChat}-1`;
      await change(p, mine, gone); await change(p, 'chats/' + d.miaChat, { 'last.deleted': true, 'last.text': 'Message deleted', searchRev: 1 });
      await p.waitForFunction((n) => (Number(document.querySelector('.suite-topbar .pml .icon-badge')?.textContent) || 0) === n - 1, had, { timeout: 6000 }).catch(async () => { throw Error(`A message taken back still counts as unread: ${had}, then ${await badge.innerText()}`); });
      // Lena takes back the last of two: the other still waits.
      await change(p, `chats/${d.lenaChat}/msgs/${d.lenaChat}-3`, { deleted: true, text: '' }); await change(p, 'chats/' + d.lenaChat, { 'last.deleted': true, 'last.text': 'Message deleted', searchRev: 1 });
      await p.waitForTimeout(800); want(Number(await badge.innerText()) === had - 1, 'The message Lena left standing no longer counts as unread.');
      await p.getByRole('option', { name: /Mia Chan/ }).first().click(); const bub = p.locator('.bub', { has: p.locator('.bub-del') }); await bub.waitFor();
      want(!await bub.locator('.bub-react, .bub-quote').count(), 'A deleted message keeps its reaction or quoted line.');
      return quiet(s);
    },
    'A learner’s reply in a discussion is a reply, not a tag, and is not news to them': async (b) => {
      const s = await session(b), p = s.p, { classId } = s.demo;
      await p.evaluate(async (classId) => {
        const { doc, setDoc } = await import('/test/mock/firestore.ts'), now = Date.now() - 6e4;
        await setDoc(doc({}, 'classes', classId, 'threads', 'food'), { title: 'Your best meal', body: 'Where were you?', by: 'teacher1', byName: 'Arda', teacher: true, at: now, lastAt: now, replyCount: 0, pinned: false, locked: false, hidden: false, approved: true, link: null, reactions: {}, mentions: [] });
      }, classId);
      await asMia(p); await p.goto(`${BASE}/discuss/food`);
      const write = async (words) => { await p.locator('.thread .composer textarea').fill(words); await p.getByRole('button', { name: 'Reply', exact: true }).click(); await p.locator('.post-text', { hasText: words }).waitFor(); };
      await write('Soup in Lisbon.'); await p.waitForTimeout(700);
      want(!await p.locator('.lb-place[href="/discuss"] .nav-badge').count(), 'A learner’s own reply is counted as new for them.');
      await write('@teacher is this right?');
      await p.goto(`${BASE}/dev.html?as=teacher`); await p.waitForFunction(() => !!window.__mockDone && sessionStorage.getItem('mockuid') === 'teacher1'); await p.goto(BASE);
      const card = (t) => p.locator('.toasts .toast', { hasText: t }); await card('Soup in Lisbon.').waitFor(); await card('is this right?').waitFor();
      const [reply, tag] = [await card('Soup in Lisbon.').innerText(), await card('is this right?').innerText()];
      want(/replied in “Your best meal”/.test(reply) && !/tagged/.test(reply), 'A reply says: ' + reply);
      want(/tagged you in a discussion/.test(tag), 'A tag says: ' + tag);
      return quiet(s);
    },
    'A colleague’s link says who is inviting and what to do without an account': async (b) => {
      const s = await session(b); await seedPeople(s.p, BASE);
      await s.p.goto(`${BASE}/people?invite`); const link = await s.p.getByRole('textbox', { name: 'Invitation link' }).inputValue();
      const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } }), q = await ctx.newPage();
      try {
        await q.goto(new URL(link).pathname.replace(/^/, BASE) + new URL(link).hash);
        await q.getByRole('heading', { name: /^\S.* invites you to be colleagues$/ }).waitFor(); const words = await q.locator('.sp-empty').innerText();
        want(!/^A teacher/m.test(words) && /This link doesn’t make one/.test(words), 'The page of a colleague’s link says: ' + words);
        if (process.env.CHAT_SHOTS) await q.screenshot({ path: process.env.CHAT_SHOTS + 'colleague-link.png' });
        await q.getByRole('button', { name: 'ask us for one' }).click(); await q.getByRole('dialog', { name: 'Ask for an invitation' }).waitFor();
      } finally { await ctx.close(); }
      return quiet(s);
    },
  };
};
