// Sharing: what is shared arrives as a card in Messages, once; and it can go as an email, with a link or a copy.
// The email part runs the server's own code, over a mail server that only keeps what it is given.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { seedPeople } from './people-seed.mjs';

const OUT = process.env.SHARE_SHOTS || '';
export async function shareSends(s, base, axe, out) {
  const p = s.p;
  if (OUT) await mkdir(OUT, { recursive: true });
  const shot = async (name) => { if (!OUT) return; await p.waitForTimeout(350); await p.screenshot({ path: `${OUT}/${name}.png` }); };
  const demo = await seedPeople(p, base);
  const fs = (k) => p.evaluate((key) => { const a = JSON.parse(localStorage.getItem('mockfs')); return key ? a[key] : a; }, k);
  const mail = () => p.evaluate(() => JSON.parse(localStorage.getItem('mockMail') ?? '[]'));
  const dm = (id) => 'dm_' + ['teacher1', id].sort().join('_');
  // The cards for one file, in one person's chat.
  const cards = async (who, id) => Object.entries(await fs()).filter(([k, m]) => k.startsWith(`chats/${dm(who)}/msgs/`) && k.split('/').length === 4 && m.file?.id === id).map(([, m]) => m);
  const learners = await p.evaluate(async ({ classId, mia }) => {
    const { doc, setDoc, updateDoc } = await import('/test/mock/firestore.ts');
    const all = JSON.parse(localStorage.getItem('mockfs'));
    const list = Object.entries(all).filter(([k, v]) => k.startsWith(`classes/${classId}/learners/`) && k.split('/').length === 4 && v.displayName).map(([k, v]) => ({ id: k.split('/')[3], name: v.displayName, uid: v.authUid }));
    const m = list.find((l) => l.id === mia);
    await updateDoc(doc({}, 'users', m.uid), { contactEmail: 'mia@home.example', learnerId: mia, classId });
    // A class whose Messages are off, and its one learner.
    await setDoc(doc({}, 'classes', 'c-quiet'), { teacherId: 'teacher1', teacherIds: ['teacher1'], name: 'Quiet class', status: 'active', messaging: { mode: 'off' } });
    await setDoc(doc({}, 'classes', 'c-quiet', 'learners', 'l-sam'), { displayName: 'Sam Reed', authUid: 'u-sam' });
    return { mia: m.name, other: list.find((l) => l !== m).name, otherId: list.find((l) => l !== m).id };
  }, demo);
  const dialog = p.getByRole('dialog', { name: /^Share “/ }), email = p.getByRole('dialog', { name: 'Send an email' });
  const btn = (name, w = dialog) => w.getByRole('button', { name, exact: true });
  const openShare = async (phone) => { await p.goto(`${base}/doc/sd-plan`); /* Empty, it opens on a phone to be written in: Share comes back with Done. */ if (phone) await p.locator('.dp-bar').getByRole('button', { name: 'Done', exact: true }).click(); await p.getByRole('button', { name: 'Share', exact: true }).click(); await btn('Done').waitFor(); };
  const pick = async (typed, name = typed, w = dialog) => {
    const box = w.getByRole('combobox').first();
    await box.click(); await box.fill(typed);
    await p.getByRole('option', { name: new RegExp(name) }).first().click();
  };
  const said = (w, words) => w.getByText(words).first().waitFor();

  // ---- one colleague: access, and a card with the words written
  await openShare();
  await pick('Amira');
  assert.equal(await dialog.getByRole('checkbox', { name: /Send in Messages/ }).isChecked(), true, 'Sending it in Messages is what happens unless it is turned off');
  await dialog.getByRole('textbox', { name: 'Add a message' }).fill('Have a look at week 3.');
  if (axe) await axe(p, 'Sharing with a colleague', out);
  await shot('1-share-window');
  await btn('Send').click();
  await said(dialog, 'Shared with Amira.');
  let got = await cards('t-amira', 'sd-plan');
  assert.equal(got.length, 1); assert.equal(got[0].text, 'Have a look at week 3.', 'No address in the words'); assert.equal(got[0].file.title, 'Term plan: adult general English');
  assert.equal((await fs('sharedDocs/sd-plan')).members['t-amira'].role, 'edit');
  // A new role, and the window opened again, send nothing.
  await dialog.getByRole('button', { name: 'What Amira Haddad can do' }).click();
  await p.getByRole('option', { name: 'Can view' }).click();
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('mockfs'))['sharedDocs/sd-plan'].members['t-amira'].role === 'view');
  await openShare(); await btn('Done').click();
  assert.equal((await cards('t-amira', 'sd-plan')).length, 1, 'The card arrives once');

  // ---- not ticked: access only, and the window says so
  await openShare(); await pick('Wei');
  await dialog.getByRole('checkbox', { name: /Send in Messages/ }).uncheck();
  assert.equal(await dialog.getByRole('textbox', { name: 'Add a message' }).count(), 0);
  await btn('Share').click(); await said(dialog, /hasn’t been sent a message/);
  assert.ok((await fs('sharedDocs/sd-plan')).members['t-wei']); assert.equal((await cards('t-wei', 'sd-plan')).length, 0);

  // ---- several people, one whose class has Messages off: a chat each, and she is named
  await pick('Sophie'); await pick('Daniel'); await pick('Sam');
  await btn('Send').click();
  await said(dialog, /Shared with Sophie, Daniel and Sam\. Sam hasn’t been told, because messages are off/);
  await shot('2-not-told');
  for (const k of ['t-sophie', 't-daniel']) assert.equal((await cards(k, 'sd-plan')).length, 1);
  assert.equal(Object.keys(await fs()).some((k) => k.includes('l-sam') && k.startsWith('chats/')), false);
  assert.equal(Object.values(await fs()).filter((v) => v?.kind === 'group' && v.members?.includes('t-sophie') && v.members?.includes('t-daniel')).length, 0, 'Nobody is put in a new group');

  // ---- a message that fails is sent again to that person only
  const chatFault = (id, code) => p.evaluate((f) => sessionStorage.setItem('mockfs-faults', f), JSON.stringify([{ op: 'set', path: 'chats/' + dm(id), count: 1, code }]));
  await openShare(); await chatFault(learners.otherId, 'unavailable');
  await pick(learners.mia.split(' ')[0], learners.mia); await pick(learners.other.split(' ')[0], learners.other);
  await btn('Send').click(); await said(dialog, /can open it, but we couldn’t send this person the message/);
  assert.equal((await cards(demo.mia, 'sd-plan')).length, 1); assert.equal((await cards(learners.otherId, 'sd-plan')).length, 0);
  await btn('Send again').click(); await said(dialog, /^Sent to /);
  assert.equal((await cards(learners.otherId, 'sd-plan')).length, 1);
  assert.equal((await cards(demo.mia, 'sd-plan')).length, 1, 'Sending again goes only to the one it didn’t reach');

  // ---- somebody the rules don't let this teacher write to (no longer a colleague): they can open it, and the window says they weren't told
  await pick('Yuki'); await chatFault('t-yuki', 'permission-denied');
  await p.evaluate(async () => { const { doc, deleteDoc } = await import('/test/mock/firestore.ts'); await deleteDoc(doc({}, 'users', 'teacher1', 'colleagues', 't-yuki')); });
  await btn('Send').click(); await said(dialog, /Shared with Yuki\. Yuki hasn’t been told: you can’t send this person messages\. Copy the link/);
  assert.equal((await cards('t-yuki', 'sd-plan')).length, 0); assert.equal(await btn('Send again').count(), 0);

  // ---- a link by email, to a colleague and a learner; one learner has no address
  await openShare(); await btn('Send an email').click();
  assert.equal(await email.getByLabel('Subject').inputValue(), 'Term plan: adult general English');
  await said(email, 'Replies go to teacher@example.com');
  await pick('kofi@harbour.example', 'Kofi', email); await pick('Mia', learners.mia, email);
  await email.getByRole('combobox').first().fill(learners.other.split(' ')[0]);
  assert.equal(await p.getByRole('option', { name: /has no email address/ }).first().getAttribute('aria-disabled'), 'true');
  await email.getByRole('combobox').first().fill('');
  await email.getByRole('textbox', { name: 'Message' }).fill('Here is the plan for next term.\n\nTell me what you think.');
  if (axe) await axe(p, 'Sending a link by email', out);
  await email.getByText('Replies go to').click(); await shot('4-email-link');
  await btn('Send', email).click();
  await said(dialog, /Your email is on its way to Kofi Mensah and Mia/);
  let sent = await mail(); assert.equal(sent.length, 2);
  assert.deepEqual(sent.map((m) => m.to.address).sort(), ['kofi@harbour.example', 'mia@home.example']); assert.equal(sent[0].replyTo.address, 'teacher@example.com');
  assert.match(sent[0].html, /\/doc\/sd-plan/); assert.equal(sent[0].attachments, undefined);
  if (OUT) { const e = await p.context().newPage(); await e.setViewportSize({ width: 720, height: 760 }); await e.setContent(sent[0].html); await e.waitForTimeout(300); await e.screenshot({ path: `${OUT}/6-email-arrives-link.png` }); await e.close(); }

  // ---- an address outside: the link won't open for them, so a copy goes
  await btn('Send an email').click();
  await pick('friend@other.example', 'friend@other.example', email);
  await said(email, /friend@other\.example can’t open this link/);
  assert.equal(await btn('Send', email).isDisabled(), true);
  await shot('5a-email-outside');
  await btn('Send a copy instead', email).click();
  await said(email, /Attached to the email/);
  if (axe) await axe(p, 'Sending a copy by email', out);
  await shot('5b-email-copy');
  // The answer is lost on its way back: pressed again, it doesn't go twice.
  await p.evaluate(() => sessionStorage.setItem('mockMailLost', 'after'));
  await btn('Send', email).click(); await said(email, /Nobody gets it twice/);
  await p.evaluate(() => sessionStorage.removeItem('mockMailLost'));
  await btn('Send again', email).click(); await said(dialog, /on its way to friend@other\.example/);
  sent = await mail(); assert.equal(sent.length, 3); assert.equal(sent[2].attachments[0].filename, 'Term plan adult general English.pdf'); assert.doesNotMatch(sent[2].html, /class="btn"/);
  if (OUT) { const e = await p.context().newPage(); await e.setViewportSize({ width: 720, height: 700 }); await e.setContent(sent[2].html); await e.waitForTimeout(300); await e.screenshot({ path: `${OUT}/7-email-arrives-copy.png` }); await e.close(); }

  // ---- one address refused by the mail server: only that one is tried again
  await btn('Send an email').click(); await pick('Lena', 'Lena', email); await pick('Kofi', 'Kofi', email);
  await p.evaluate(() => sessionStorage.setItem('mockMailFail', 'EENVELOPE lena@'));
  await btn('Send', email).click(); await said(email, /We couldn’t send the email to Lena Park/);
  await p.evaluate(() => sessionStorage.removeItem('mockMailFail'));
  await btn('Send again', email).click(); await said(dialog, /on its way to Lena Park and Kofi Mensah/);
  assert.deepEqual((await mail()).slice(3).map((m) => m.to.address), ['kofi@harbour.example', 'lena@harbour.example']);

  // ---- the cards in the chat
  await p.goto(`${base}/people?c=${dm('t-amira')}`);
  await p.locator('.msg-file').getByText('Term plan: adult general English').waitFor(); await shot('3-card-in-chat');
  const under = await p.locator('.bub-box:has(> .msg-file)').last().evaluate((b) => b.querySelector('.bub-meta').getBoundingClientRect().top - b.querySelector('.msg-file').getBoundingClientRect().bottom);
  assert.ok(under >= 0, 'The time stands under the card, not on it');
  for (const row of await p.locator('.pp-row').allInnerTexts()) assert.doesNotMatch(row, /https?:|www\./, 'The list of chats shows no address');
  await p.locator('.pp-row', { hasText: 'Amira Haddad' }).getByText('You: Have a look at week 3.', { exact: true }).waitFor();

  // ---- a phone
  await p.setViewportSize({ width: 390, height: 844 });
  await openShare(true); await pick('Tom', 'Tom');
  if (axe) await axe(p, 'Sharing on a phone', out);
  assert.equal(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth + 1), true, 'The Share window fits a phone');
  assert.equal(await dialog.getByRole('button', { name: 'Cancel' }).count(), 0, 'On a phone the × is the way back');
  const [send, foot] = await Promise.all([btn('Send').boundingBox(), dialog.locator('.wn-foot').boundingBox()]);
  assert.ok(send.width > foot.width - 40 && send.y > (await btn('Copy link').boundingBox()).y, 'Send has the whole width, under the two others');
  await shot('8-phone-share');
  await btn('Send an email').click(); await email.waitFor();
  assert.ok((await email.getByRole('textbox', { name: 'Message' }).boundingBox()).height >= 96, 'Room for about four lines');
  assert.equal(await email.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth + 1), true, 'The email window fits a phone');
  await shot('9-phone-email');
  await p.setViewportSize({ width: 1300, height: 900 });
  // The messages and emails that were made to fail are the only things that went wrong.
  const other = (s.errors ?? []).filter((e) => !/its message did not go|Error: internal|HttpsError|unavailable|A material email did not go: EENVELOPE failed/.test(e));
  assert.deepEqual(other, []); if (s.errors) s.errors.length = 0;
  return s;
}
