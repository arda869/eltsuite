// Chats and calls on a phone. Journeys of test/smoke.mjs, with the call's stand-in (test/mock): nobody is really rung.
import { learner } from './phone-learner.mjs';
import assert from 'node:assert/strict';
import { drag, fingers, keyboard, phone, pic, until, wide } from './phone-files.mjs';
import { seedPeople } from './people-seed.mjs';

const top = (p) => p.locator('.pho-sheet:not([data-leaving] *)').last();
const still = (p) => p.waitForTimeout(350); // a sheet has come all the way up
const oneBack = async (p) => { await p.goBack(); await p.waitForTimeout(400); };
/** Who else is in the stand-in's room. */
const inRoom = (p, url, list) => p.evaluate(([url, list]) => {
  const m = JSON.parse(localStorage.mockcalls || '{}'); m[url] ??= {};
  for (const k of Object.keys(m[url])) if (k.startsWith('s-')) delete m[url][k];
  for (const name of list) m[url][`s-${name}`] = { name, at: Date.now(), audio: true, video: true, userData: { role: 'learner', key: name } };
  localStorage.mockcalls = JSON.stringify(m); window.dispatchEvent(new StorageEvent('storage', { key: 'mockcalls', newValue: localStorage.mockcalls }));
}, [url, list]);

// A call over a chat: small, it is along the top and the chat can still be written in; on its side it is still a phone.
async function calls(s, BASE, axe) {
  const url = 'mock:/phone', chat = (await seedPeople(s.p, BASE)).lenaChat;
  for (const [w, h] of [[390, 844], [844, 390], [320, 640]]) {
    const at = `at ${w} px`, p = await phone(s, w, h), ks = p.locator('.ks'), box = p.locator('.chat-box .ProseMirror');
    await p.addInitScript(() => localStorage.setItem('mockdevices', JSON.stringify([['m1', 'Phone microphone', 'audioinput'], ['c1', 'Front camera', 'videoinput'], ['c2', 'Back camera', 'videoinput']].map(([deviceId, label, kind]) => ({ deviceId, label, kind })))));
    await p.goto(`${BASE}/people?c=${chat}`); await box.waitFor({ timeout: 60000 }); await p.waitForFunction(() => !!window.__openCall);
    await p.evaluate((url) => window.__openCall({ url, title: 'Speaking club', kind: 'video', chatId: 'x' }), url); await ks.waitFor();
    await inRoom(p, url, ['Lena Park', 'Leo Wong', 'Sara Lopez']); await until(p, `not everybody can be seen ${at}`, async () => (await ks.locator('.ks-tile:visible').count()) === 4);
    assert.ok(/ks-full/.test(await ks.getAttribute('class')), `the call isn’t the whole screen ${at}`); await fingers(p, '.ks-ctrl', `the call’s buttons ${at}`); await wide(p, at); await axe(p, `A call on a phone ${at}`); await pic(p, `call-${w}`);
    // More: rows in a sheet. Back goes from the list of cameras to More, then to the call.
    await ks.getByRole('button', { name: 'More', exact: true }).tap(); await top(p).getByRole('button', { name: 'Camera Front camera' }).tap();
    await top(p).getByRole('radio', { name: 'Back camera' }).waitFor(); await still(p); await fingers(p, '.pho-sheet', `the cameras ${at}`); await axe(p, `A call’s cameras ${at}`); await oneBack(p);
    await top(p).getByRole('button', { name: 'Turn the camera round' }).tap(); await until(p, `the sheet stays ${at}`, async () => !(await p.locator('.pho-sheet').count()));
    await ks.getByRole('button', { name: 'More', exact: true }).tap(); await top(p).getByRole('button', { name: 'Camera Back camera' }).waitFor(); await oneBack(p); assert.ok(await p.locator('.ks-full').count(), `Back left the call’s screen ${at}`);
    // The people in it: one of them can be taken out of the call.
    await ks.getByRole('button', { name: 'People', exact: true }).tap(); await top(p).getByRole('button', { name: /Leo Wong/ }).first().tap();
    await top(p).getByRole('button', { name: 'Remove from the call' }).waitFor(); await still(p); await fingers(p, '.pho-sheet', `one person’s sheet ${at}`); await axe(p, `One person in a call ${at}`); await oneBack(p); await oneBack(p);
    assert.equal(await p.locator('.pho-sheet').count(), 0, `People stays open ${at}`); assert.ok(await p.locator('.ks-full').count(), `Back from People made the call small ${at}`);
    // Back makes it small: along the top, with the chat's writing in reach, also over the keyboard.
    await oneBack(p); const small = p.locator('.ks-mini'); await small.waitFor(); await fingers(p, '.ks-mini', `the small call ${at}`);
    for (const px of [0, h > 500 ? 300 : 150]) {
      await keyboard(p, px); await p.waitForTimeout(250); const bar = await small.boundingBox(), words = await box.boundingBox();
      assert.ok(bar.y <= 1 && words.y >= bar.y + bar.height && words.y + words.height <= h - px + 1, `the small call and the writing box don’t share the screen ${at}, keyboard ${px}: ${JSON.stringify([bar, words])}`);
    }
    await keyboard(p, 0); await box.tap(); await p.keyboard.type('Can you hear me?'); assert.match(await box.innerText(), /Can you hear me\?/); await wide(p, at); await axe(p, `A small call over a chat ${at}`); await pic(p, `small-${w}`);
    await small.getByRole('button', { name: /^Open the call/ }).tap(); await p.locator('.ks-full').waitFor(); await ks.locator('.ks-leave').tap(); await ks.waitFor({ state: 'detached' });
    assert.equal(await p.evaluate(() => document.documentElement.style.getPropertyValue('--proxy-h')), '', `the page keeps room for a call that ended ${at}`);
    await p.context().close();
  }
}

// Writing in a chat: who gave a reaction, a way down to the newest message, a photo, emoji, a change, a tag and Message info.
async function writes(s, BASE, axe) {
  const { lenaChat } = await seedPeople(s.p, BASE);
  await s.p.evaluate(async () => {
    const { doc, collection, getDoc, getDocs, updateDoc } = await import('/test/mock/firestore.ts'), { db } = await import('/src/lib/firebase.ts');
    const mine = (await getDocs(collection(db, 'chats', 'g-class', 'msgs'))).docs.find((d) => /surveys/.test(d.data().text)), names = (await import('/src/lib/chat.ts')).QUICK_REACTS;
    const who = (await getDoc(doc(db, 'chats', 'g-class'))).data().members.filter((k) => k !== mine.data().by);
    await updateDoc(doc(db, 'chats', 'g-class', 'msgs', mine.id), { reactions: { [names[0]]: who.slice(0, 2) } });
  });
  for (const [w, h] of [[390, 844], [844, 390], [320, 640]]) {
    const at = `at ${w} px`, p = await phone(s, w, h), box = p.locator('.chat-box .ProseMirror'), add = p.getByRole('button', { name: 'Add', exact: true });
    const gone = () => until(p, `a sheet stays ${at}`, async () => !(await p.locator('.pho-sheet').count()));
    await p.goto(`${BASE}/people?c=g-class`); await box.waitFor({ timeout: 60000 }); const mine = p.locator('.bub.mine .bub-box').last();
    // A tap on a message: the names behind each reaction, then Message info in a sheet.
    await mine.tap(); await top(p).locator('.bub-by', { hasText: 'Leo Wong, Sara' }).waitFor(); await still(p); if (h > 500) await fingers(p, '.pho-sheet', `a message’s sheet ${at}`); await axe(p, `A message’s sheet ${at}`); await pic(p, `react-${w}`);
    await top(p).getByRole('button', { name: 'Message info' }).tap(); await top(p).getByRole('heading', { name: 'Message info' }).waitFor(); await still(p); await axe(p, `Message info on a phone ${at}`); await oneBack(p); await gone();
    // Several emoji, one after the other, without the keyboard.
    await p.getByRole('button', { name: 'Emoji', exact: true }).tap(); const cell = p.locator('.em-sheet .em-cell'); await cell.first().waitFor(); await still(p); await cell.nth(3).tap(); await cell.nth(5).tap();
    assert.ok(await p.locator('.em-sheet').isVisible(), `the emoji close after one ${at}`); const one = await cell.nth(3).boundingBox(); assert.ok(one.width >= 40 && one.height >= 44, `an emoji is small for a finger ${at}: ${JSON.stringify(one)}`);
    await axe(p, `Emoji on a phone ${at}`); await pic(p, `emoji-${w}`); await oneBack(p); await gone(); assert.equal([...new Intl.Segmenter().segment(await box.evaluate((e) => e.editor.getText().trim()))].length, 2, `two emoji aren’t in the box ${at}`);
    // A photo from the phone goes in the box, ready to send, and leaves the buttons in sight.
    await add.tap(); await top(p).getByText('Take a photo').waitFor(); await still(p); if (h > 700) await fingers(p, '.pho-sheet', `what can be added ${at}`); const [pick] = await Promise.all([p.waitForEvent('filechooser'), top(p).getByText('Photos from this phone').tap()]);
    await pick.setFiles('public/icons/apple-touch-icon.png'); const photo = box.locator('.pic-node img'); await photo.waitFor(); await gone();
    await until(p, `the photo fills the box ${at}`, async () => { const b = await photo.boundingBox(); return b.height > 20 && b.height <= 121; }); assert.ok(await p.getByRole('button', { name: 'Send', exact: true }).isVisible(), `no Send ${at}`); await wide(p, at); await pic(p, `photo-${w}`);
    await p.getByRole('button', { name: 'Send', exact: true }).tap(); await p.locator('.bub.mine .pic-node img, .bub.mine .pic img').first().waitFor();
    // Changing a message: one line says so, with a button to stop.
    await p.locator('.bub.mine .bub-box', { hasText: 'surveys' }).tap(); await top(p).getByRole('button', { name: 'Edit', exact: true }).tap(); await keyboard(p, h > 500 ? 300 : 150); const bar = p.locator('.chat-replying.is-now'); await bar.waitFor(); await still(p);
    await pic(p, `edit-${w}`); assert.equal((await bar.innerText()).trim(), 'Editing your message', at); assert.ok((await bar.boundingBox()).height <= 48, `the line above the box is tall ${at}`); await fingers(p, '.chat-replying', `the line above the box ${at}`); await bar.getByRole('button', { name: 'Stop editing' }).tap(); await bar.waitFor({ state: 'detached' });
    // The names for a tag are above the keyboard.
    await box.tap(); await p.keyboard.type('@'); const names = p.locator('.mention-menu'); await names.waitFor(); await p.waitForTimeout(200); const list = await names.boundingBox(), line = await box.boundingBox();
    assert.ok(list.y >= 0 && list.y + list.height <= line.y + line.height, `the names for a tag are under the keyboard ${at}: ${JSON.stringify([list, line])}`); await p.keyboard.press('Escape'); await p.keyboard.press('Backspace'); await keyboard(p, 0);
    // Further up: a button goes back to the newest message, with how many came since.
    await p.goto(`${BASE}/people?c=${lenaChat}`); await p.locator('.bub').first().waitFor({ timeout: 60000 }); await p.addStyleTag({ content: '.chat-day { padding-bottom: 700px }' });
    const down = p.getByRole('button', { name: /^Go to the newest message/ });
    // A chat that is still opening goes to its end by itself, so a busy computer may need to scroll up again.
    for (let n = 0; n < 20 && !(await down.isVisible()); n++) for (const y of [9999, 0]) { await p.locator('.chat-body').evaluate((e, y) => { e.scrollTop = y; }, y); await p.waitForTimeout(150); }
    await down.waitFor(); await fingers(p, '.chat-down', `the way down ${at}`);
    await p.evaluate(async (id) => { const { doc, getDoc } = await import('/test/mock/firestore.ts'), { db } = await import('/src/lib/firebase.ts'), { sendMsg } = await import('/src/lib/chat.ts'); await sendMsg({ id, ...(await getDoc(doc(db, 'chats', id))).data() }, { key: 't-lena', name: 'Lena Park', role: 'teacher' }, { text: 'One more thing.' }); }, lenaChat);
    await p.getByRole('button', { name: 'Go to the newest message. 1 new' }).tap(); await down.waitFor({ state: 'detached' });
    // Choosing people: the list is there first, not the keyboard.
    await p.goto(`${BASE}/people?invite`); const steps = p.locator('.pp-steps'); await steps.waitFor({ timeout: 60000 }); assert.ok((await p.locator('.pp-inv-link, .pp-make').first().boundingBox()).y < (await steps.boundingBox()).y, `the link is under the steps ${at}`); await fingers(p, '.pp-invite', `inviting ${at}`); await wide(p, at);
    await p.context().close();
  }
}

// The list is the page, with New in its corner; the bell and About are what a phone has for them.
async function list(s, BASE, axe) {
  const { lenaChat } = await seedPeople(s.p, BASE);
  for (const [w, h] of [[390, 844], [844, 390], [320, 640]]) {
    const at = `at ${w} px`, p = await phone(s, w, h), side = p.locator('.pp-side'), gone = () => until(p, `a sheet stays ${at}`, async () => !(await p.locator('.pho-sheet').count()));
    await p.goto(`${BASE}/people`); const make = p.getByRole('button', { name: 'New', exact: true }); await make.waitFor({ timeout: 60000 }); await p.getByText('Lena Park').first().waitFor(); await still(p);
    const edge = await side.boundingBox(); assert.ok(edge.x <= 0 && edge.width >= w, `the list has a frame ${at}: ${JSON.stringify(edge)}`); await fingers(p, '.pp-bar', `the bar over the list ${at}`); await wide(p, at); await axe(p, `People on a phone ${at}`); await pic(p, `list-${w}`);
    // All of it moves together, and the last row can be brought clear of New.
    await side.evaluate((e) => { e.scrollTop = 9999; }); await p.waitForTimeout(300); const last = await p.locator('.pp-list .pp-row').last().boundingBox(), corner = await make.boundingBox(); assert.ok(last.y + last.height <= corner.y + 1, `the last row is under New ${at}: ${JSON.stringify([last, corner])}`);
    const stood = await side.evaluate((e) => e.scrollTop); await p.locator('.pp-list .pp-row').last().tap(); await p.locator('.chat').waitFor(); assert.equal(await make.count(), 0, `New is over a chat ${at}`); await oneBack(p); await make.waitFor(); await p.waitForTimeout(300); const now = await side.evaluate((e) => [e.scrollTop, e.scrollHeight - e.clientHeight]); assert.ok(stood > 40 && (Math.abs(now[0] - stood) < 3 || now[0] === now[1]), `Back lost the place in the list ${at}: ${JSON.stringify([stood, ...now])}`);
    await make.tap(); await top(p).getByText('New chat').tap(); await p.locator('.msg-new-win').waitFor(); await still(p); assert.ok(!(await p.evaluate(() => document.activeElement?.matches('input, textarea'))), `the keyboard opens over the names ${at}`); await oneBack(p); await until(p, `the window stays ${at}`, async () => !(await p.locator('.msg-new-win').count()));
    // The bell: rows with switches, in a sheet.
    await side.evaluate((e) => { e.scrollTop = 0; }); await p.getByRole('button', { name: 'Message settings' }).tap(); const mail = top(p).getByRole('switch', { name: /^Email me about unread messages/ }); await mail.waitFor(); await still(p); await pic(p, `bell-${w}`); await axe(p, `Message settings on a phone ${at}`);
    const was = await mail.getAttribute('aria-checked'); await mail.tap(); await until(p, `the switch doesn’t change ${at}`, async () => (await mail.getAttribute('aria-checked')) !== was); await mail.tap(); await oneBack(p); await gone();
    // About: a page of its own, the arrow and Back go to the chat, and what can be done has a row each.
    for (const [chat, about, row] of [[lenaChat, 'About Lena', /^Block Lena/], ['g-team', 'About this group', 'Leave the group']]) {
      await p.goto(`${BASE}/people?c=${chat}`); await p.locator('.bub').first().waitFor({ timeout: 60000 }); await p.locator('button.chat-head-t').tap(); const pane = p.locator('.pp-pan'); await pane.getByRole('heading', { name: about }).first().waitFor(); await still(p);
      const act = pane.getByRole('button', { name: row }); await act.scrollIntoViewIfNeeded(); const b = await act.boundingBox(); assert.ok(b.height >= 48 && b.width >= Math.min(w, 600) - 64, `${about}: a small button ${at}: ${JSON.stringify(b)}`); await axe(p, `${about} on a phone ${at}`); await pic(p, `about-${chat === 'g-team' ? 'group' : 'one'}-${w}`); await wide(p, at);
      await oneBack(p); await pane.waitFor({ state: 'detached' }); assert.ok(await p.locator('.chat-box').isVisible(), `Back from ${about} left the chat ${at}`); await p.locator('button.chat-head-t').tap(); await pane.getByRole('button', { name: 'Back to the chat' }).tap(); await pane.waitFor({ state: 'detached' });
    }
    await p.context().close();
  }
}

// One discussion is a screen: the arrow goes to the list, and the reply is along the bottom, above the keyboard.
async function discussion(s, BASE, axe) {
  const { demo: d } = s, now = Date.now(), post = (by, byName, teacher, at, body) => ({ body, by, byName, teacher, at, approved: true, hidden: false });
  await s.p.evaluate(([c, x, posts]) => { const m = JSON.parse(localStorage.mockfs); m[`classes/${c}/threads/walk`] = x; posts.forEach((y, i) => { m[`classes/${c}/threads/walk/posts/p${i}`] = y; }); localStorage.mockfs = JSON.stringify(m); }, [d.classId,
    { ...post('teacher1', 'Arda', true, now - 9e6, 'Where do you like to walk? Say why you go there.'), title: 'A place you walk to', lastAt: now - 6e5, pinned: false, locked: false, replyCount: 9 }, Array.from({ length: 9 }, (_, i) => post(`l${i}`, ['Mia Chan', 'Leo Wong', 'Sara Lee'][i % 3], false, now - 8e6 + i * 6e4, 'I walk by the river because it is quiet in the morning.'))]);
  for (const [w, h] of [[390, 844], [844, 390], [320, 640]]) {
    const at = `at ${w} px`, p = await phone(s, w, h), open = p.locator('.thread');
    await p.goto(`${BASE}/class/${d.classId}?tab=discussion`); await p.locator('.disc-row button').first().tap(); await open.waitFor(); await still(p);
    assert.ok(!(await p.locator('.cw-tabs').isVisible()), `the class’s tabs are over a discussion ${at}`); const box = open.getByRole('textbox'), foot = p.locator('.composer.is-foot'), send = foot.getByRole('button', { name: 'Reply' });
    for (const px of [0, h > 500 ? 300 : 150]) { await keyboard(p, px); await p.waitForTimeout(200); const b = await foot.boundingBox(); assert.ok(b.height < 80 && b.y + b.height <= h - px + 1, `the reply isn’t along the bottom ${at}, keyboard ${px}: ${JSON.stringify(b)}`); }
    await keyboard(p, 0); await fingers(p, '.composer.is-foot', `the reply ${at}`); await fingers(p, '.post .rx', `the reactions ${at}`); await wide(p, at); await axe(p, `A discussion on a phone ${at}`); await pic(p, `discussion-${w}`);
    await box.fill(`Me too, ${w}.`); await send.tap(); const mine = open.getByText(`Me too, ${w}.`); await mine.waitFor(); await mine.evaluate((e) => e.scrollIntoView({ block: 'end' })); await p.locator('.post').last().locator('.post-foot').scrollIntoViewIfNeeded();
    const more = await p.locator('.post').last().boundingBox(), line = await foot.boundingBox(); await p.locator('.page-frame').evaluate((e) => { e.scrollTop = 99999; }); assert.ok((await p.locator('.post').last().boundingBox()).y + more.height <= line.y + 1, `the last reply is under the box ${at}`);
    await p.getByRole('button', { name: 'Back to Discussion' }).or(p.getByRole('link', { name: 'Back to Discussion' })).first().tap(); await p.locator('.disc-list').waitFor(); assert.ok(await p.locator('.cw-tabs').isVisible());
    await p.locator('.disc-row button').first().tap(); await open.waitFor(); await oneBack(p); await p.locator('.disc-list').waitFor(); await p.context().close();
  }
  // A learner's: the same screen, without the tabs at the foot.
  const x = await learner(s, BASE), { f } = x; await f.goto(`${BASE}/discuss/walk`); await f.locator('.composer.is-foot').waitFor(); await still(f); const b = await f.locator('.composer.is-foot').boundingBox(); assert.ok(b.y + b.height >= 843, `something is under a learner’s reply: ${JSON.stringify(b)}`);
  await fingers(f, '.composer.is-foot', 'a learner’s reply'); await wide(f, 'a learner’s discussion'); await axe(f, 'A learner’s discussion on a phone'); await pic(f, 'discussion-learner'); await x.ctx.close();
}

export const phonePeopleJourneys = {
  'Phone: the list of people is the page, and the bell and About are a phone’s own': list,
  'Phone: a discussion is a screen of its own, with the reply along the bottom': discussion,
  'Phone: a chat has photos, emoji, who reacted and a way down to the newest message': writes,
  'Phone: a call is small along the top, so a chat can be written in, and is still a phone on its side': calls,
};
