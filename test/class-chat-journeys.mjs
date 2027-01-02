// Messages and Discussion in Class settings and in an organisation's rules, the chat every class has, and that chat
// beside an online lesson.
import { fillNewClass } from './make-class.mjs';
import { until } from './phone-files.mjs';
import { device, teachOnPhone } from './phone-teacher.mjs';
import { call, here, learner, lesson, teach } from './rooms-journeys.mjs';

const need = (ok, what) => { if (!ok) throw new Error(what); };
const fsOf = (p) => p.evaluate(() => JSON.parse(localStorage.mockfs));
const classChats = async (p) => Object.entries(await fsOf(p)).filter(([k, v]) => /^chats\/[^/]+$/.test(k) && v.createdBy === 'class');
const pick = async (p, box, label, choice) => { await box.getByRole('button', { name: label }).or(box.getByRole('combobox', { name: label })).first().click(); await p.getByRole('option', { name: choice, exact: true }).click(); };
async function settings(p, section) {
  await p.getByRole('button', { name: 'Class actions' }).click(); await p.getByRole('menuitem', { name: 'Class settings', exact: true }).click();
  const box = p.locator('.cs-dialog'); await box.waitFor(); await box.getByRole('tab', { name: section, exact: true }).click(); return box;
}
const write = async (p, box, words) => { await box.locator('.ProseMirror').first().click(); await p.keyboard.type(words); await box.locator('.chat-send').click(); await box.locator('.bub.mine').filter({ hasText: words }).waitFor(); };

export const classChatJourneys = ({ session, axe, BASE, out }) => ({
  'Class settings: Messages and Discussion say who learners write to, what they send and when, and keep to the organisation’s limits': async (b) => {
    const s = await session(b), { p } = s, d = await p.evaluate(() => JSON.parse(localStorage.mockdemo)), C = 'classes/' + d.classId;
    await p.goto(`${BASE}/class/${d.classId}`);
    let box = await settings(p, 'Messages');
    need(await box.getByRole('checkbox', { name: /^Messages in this class/ }).isChecked() && await box.getByRole('checkbox', { name: /^Class chat/ }).isChecked(), 'An older class doesn’t start as it was, with a class chat.');
    need(await box.getByRole('button', { name: 'Files', exact: true }).getAttribute('aria-pressed') === 'false', 'Files from learners are on before a teacher turned them on.');
    if (axe) await axe(p, 'Class settings, Messages', out);
    await pick(p, box, 'Learners can message', 'Teachers, and groups I make'); await pick(p, box, 'Learners can call', 'Only teachers'); await pick(p, box, 'When learners can write', 'From 7:00 to 21:00');
    await box.getByRole('button', { name: 'Links', exact: true }).click(); await box.getByRole('button', { name: 'Files', exact: true }).click();
    await box.getByRole('tab', { name: 'Discussion', exact: true }).click(); await box.getByText('Learners can start discussions').click(); await box.getByRole('button', { name: 'Links', exact: true }).last().click();
    await box.getByRole('button', { name: 'Save changes' }).click(); await box.waitFor({ state: 'detached' });
    const c = (await fsOf(p))[C];
    need(c.messaging.mode === 'groups' && c.messaging.calls === 'teachers' && c.messaging.no.join() === 'links' && c.messaging.hours.from === 420 && c.messaging.hours.to === 1260 && Object.keys(c.messaging.hours.y).length === 10, 'What was chosen isn’t what was saved: ' + JSON.stringify(c.messaging).slice(0, 300));
    need(c.discussion.learnersStart === false && c.discussion.no.join() === 'links', 'The discussion settings weren’t saved.');
    // The Discussion page has the same settings, not others.
    await p.goto(`${BASE}/class/${d.classId}?tab=discussion`); await p.getByRole('button', { name: 'Discussion settings' }).click();
    const win = p.getByRole('dialog', { name: 'Discussion settings' }); await win.waitFor(); need(!await win.getByRole('checkbox', { name: /^Learners can start discussions/ }).isChecked(), 'The Discussion page has settings of its own.'); await p.keyboard.press('Escape');
    // An organisation's limits: only what it allows is offered, and it says who chose.
    await p.evaluate((C) => { const fs = JSON.parse(localStorage.mockfs), org = fs[C].org || 'o1'; fs[C].org = org; fs[C].messaging = { mode: 'free' }; fs[`orgs/${org}/shown/messages`] = { name: 'Harbour School', voiceNotes: false, messages: { who: 'groups', calls: 'off', no: ['gifs'] }, discussions: { on: false } }; localStorage.mockfs = JSON.stringify(fs); }, C);
    await p.goto(`${BASE}/class/${d.classId}`); box = await settings(p, 'Messages');
    await box.getByText('Harbour School sets the limits for this.').waitFor(); await box.getByText('Set by Harbour School').first().waitFor();
    need(!await box.getByRole('button', { name: 'GIFs', exact: true }).count() && !await box.getByRole('button', { name: 'Voice notes', exact: true }).count(), 'What the organisation turned off is still offered.');
    await box.getByRole('tab', { name: 'Discussion', exact: true }).click(); need(await box.getByRole('checkbox', { name: /^Discussion in this class/ }).isDisabled(), 'A class can turn on what its organisation turned off.');
    return s;
  },
  'Make a class: how old the learners are sets what messages start with, an organisation’s limits win, and an older class is as it was': async (b) => {
    const s = await session(b), { p } = s, d = await p.evaluate(() => JSON.parse(localStorage.mockdemo));
    const made = async (name) => { await p.waitForFunction((n) => Object.values(JSON.parse(localStorage.mockfs)).some((v) => v?.name === n && v.classCode), name); return Object.values(await fsOf(p)).find((v) => v?.name === name && v.classCode); };
    const make = async (name, ages) => {
      await p.goto(`${BASE}/classes`); await p.getByRole('button', { name: 'Make a class', exact: true }).first().click(); const w = p.getByRole('dialog', { name: 'Make a class', exact: true }); await w.waitFor();
      await w.getByText('Still needed: a class name and how old your learners are').waitFor(); need(!await w.getByRole('radiogroup', { name: /^How old/ }).getByRole('radio', { checked: true }).count(), 'An age is chosen before the teacher chooses.');
      const high = () => w.evaluate((e) => e.offsetHeight), size = await high(); await w.getByLabel('Class name', { exact: true }).fill(name); need(await w.getByRole('button', { name: 'Make the class' }).isDisabled(), 'A class can be made without saying how old the learners are.');
      await fillNewClass(w, name, ages); need(size === await high(), 'The window changed size.'); if (axe && ages === 'Under 13') await axe(p, 'Make a class, ages', out);
      await w.getByRole('button', { name: 'Make the class' }).click(); await p.waitForURL('**/class/**'); return made(name);
    };
    let c = await make('Tuesday club', 'Under 13'); need(c.ages === 'under13' && c.messaging.mode === 'teacher' && c.messaging.write === 'teachers' && c.messaging.no.includes('voice') && c.messaging.no.includes('links') && c.discussion.learnersStart === false && c.discussion.replies === false && c.discussion.no.includes('links'), 'A class for under 13s starts differently: ' + JSON.stringify(c.messaging));
    // Another answer later changes nothing by itself; the starting settings are offered, with what they change.
    let box = await settings(p, 'Messages'); await pick(p, box, 'Learners’ ages', '13 to 17'); await box.getByText('Your settings haven’t changed.', { exact: false }).waitFor(); await box.getByText('Learners can message: teachers, and groups I make').waitFor();
    await box.getByRole('button', { name: 'Use the starting settings for 13 to 17s' }).click(); await box.locator('.ages-offer').waitFor({ state: 'detached' }); await box.getByRole('button', { name: 'Save changes' }).click(); await box.waitFor({ state: 'detached' });
    c = await made('Tuesday club'); need(c.ages === 'teens' && c.messaging.mode === 'groups' && c.messaging.no.join() === 'files' && c.discussion.learnersStart === true, 'The starting settings weren’t used.');
    // An older class: no answer, and nothing about it changes.
    // A class from before the question.
    await p.evaluate((k) => { const fs = JSON.parse(localStorage.mockfs); for (const f of ['ages', 'messaging', 'discussion']) delete fs[k][f]; localStorage.mockfs = JSON.stringify(fs); }, 'classes/' + d.classId);
    await p.goto(`${BASE}/class/${d.classId}`); box = await settings(p, 'Messages'); await box.getByText('Not chosen').waitFor(); need(!await box.locator('.ages-offer').count(), 'An older class is asked for the ages.'); await p.keyboard.press('Escape');
    // The organisation's limit wins over the start.
    await p.evaluate(() => { const fs = JSON.parse(localStorage.mockfs); fs['orgs/rec-org'] = { name: 'Harbour School', plan: 'school', limitGb: 50, adminEmails: [], teachers: { teacher1: { name: 'Arda', email: 'teacher@example.com' } }, policy: { messages: { who: 'teacher', no: ['gifs'] } } }; fs['accounts/teacher1'] = { ...(fs['accounts/teacher1'] ?? {}), org: 'rec-org' }; localStorage.mockfs = JSON.stringify(fs); });
    c = await make('Grown-ups', 'Adults'); need(c.messaging.mode === 'teacher' && c.messaging.no.includes('gifs'), 'A class starts past what its organisation allows: ' + JSON.stringify(c.messaging));
    return s;
  },
  'Organisation admin: Messages and discussions are the most a teacher can choose, and learners’ pages know': async (b) => {
    const s = await session(b), { p } = s;
    await p.evaluate(() => { const fs = JSON.parse(localStorage.mockfs); fs['orgs/rec-org'] = { name: 'Harbour School', plan: 'school', limitGb: 50, adminEmails: ['teacher@example.com'], teachers: { teacher1: { name: 'Arda', email: 'teacher@example.com' } }, policy: {} }; fs['accounts/teacher1'] = { ...(fs['accounts/teacher1'] ?? {}), org: 'rec-org' }; localStorage.mockfs = JSON.stringify(fs); });
    await p.goto(`${BASE}/org-admin?org=rec-org&tab=rules`); await p.getByRole('heading', { name: 'Messages and discussions' }).waitFor();
    await pick(p, p, 'Learners can message', 'Only their teachers'); await pick(p, p, 'Learners can call', 'Only teachers');
    await p.waitForFunction(() => { const fs = JSON.parse(localStorage.mockfs), a = fs['orgs/rec-org'].policy.messages, b = fs['orgs/rec-org/shown/messages']; return a?.who === 'teacher' && a.calls === 'teachers' && b?.messages?.who === 'teacher' && b.name === 'Harbour School'; });
    if (axe) await axe(p, 'Organisation rules, Messages and discussions', out);
    return s;
  },
  'Class chat: it is there by itself, everybody is in it, only teachers write when the class says so, and nobody can leave': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE), C = d.C;
    await p.goto(`${BASE}/class/${d.classId}`); await p.waitForFunction(() => Object.values(JSON.parse(localStorage.mockfs)).some((v) => v?.createdBy === 'class'));
    const [[key, c], ...more] = await classChats(p); need(!more.length && c.title === 'A1 Evening' && c.members.length === 8 && Object.values(c.roles).filter((r) => r === 'learner').length === 7, 'The class chat isn’t the class: ' + JSON.stringify(c).slice(0, 300));
    await p.goto(`${BASE}/people?c=${key.split('/')[1]}`); const main = p.locator('.pp-main'); await write(p, main, 'Welcome, everyone.');
    await main.locator('.chat-acts').getByRole('button', { name: 'More', exact: true }).click(); need(!await p.getByRole('menuitem', { name: /Leave the group|Delete/ }).count(), 'Somebody can leave the class chat by themselves.'); await p.keyboard.press('Escape');
    const l = await learner(s, BASE, 'Mia', false); await l.goto(`${BASE}/people?c=${key.split('/')[1]}`); const theirs = l.locator('.pp-main');
    await theirs.getByText('Welcome, everyone.').waitFor(); await write(l, theirs, 'Hello'); need(!await theirs.getByRole('button', { name: /^(Audio|Video) call/ }).count(), 'A learner can ring the whole class.');
    const say = (patch) => p.evaluate(async ([C, patch]) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'), { db } = await import('/src/lib/firebase.ts'); await updateDoc(doc(db, C), patch); }, [C, patch]);
    // The chat has the class's name: nobody names it apart, and a new name for the class is the chat's too. One tile for both sides.
    need(!await p.getByRole('button', { name: 'Rename the group' }).count(), 'The class chat can be given a name of its own.');
    const tile = (q) => q.locator('.pp-group-face').first().evaluate((e) => e.textContent + getComputedStyle(e).backgroundColor); need(await tile(p) === await tile(l), 'The class chat’s tile isn’t the same for a teacher and a learner.');
    await say({ name: 'A1 Saturday' }); await p.waitForFunction((key) => JSON.parse(localStorage.mockfs)[key].title === 'A1 Saturday', key, { polling: 300 });
    await say({ messaging: { write: 'teachers' } }); await theirs.getByText('Your teacher’s messages to the class appear here.').waitFor(); need(!await theirs.locator('.ProseMirror').count(), 'The writing box is still there.');
    // Outside the times: when they can write again, in plain words.
    const min = new Date().getUTCHours() * 60 + new Date().getUTCMinutes(), later = min < 1300 ? [min + 60, min + 120] : [60, 120], y = Object.fromEntries([0, 1].map((i) => [new Date().getUTCFullYear() + i, [0, 4e12, 0, 4e12, 0]]));
    await say({ messaging: { hours: { from: later[0], to: later[1], tz: 'UTC', y } } }); await theirs.getByText(/^You can write from \d+:\d\d/).waitFor();
    // What the class doesn't send isn't offered, and a link says so instead of going.
    await say({ messaging: { no: ['pictures', 'gifs', 'voice', 'questions', 'links'] } }); await theirs.locator('.ProseMirror').waitFor(); need(!await theirs.locator('.chat-gif').count(), 'GIFs are still offered.');
    await theirs.locator('.ProseMirror').first().click(); await l.keyboard.type('See https://example.com'); await theirs.locator('.chat-send').click(); await theirs.getByText('You can’t send links in this class.').waitFor();
    return s;
  },
  'Past classes: chats of an archived or deleted class can only be read, come back unread, and a teacher who stops teaching loses them': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE), C = d.C, side = (q) => q.locator('.pp-side'), fold = (q) => side(q).getByRole('button', { name: /^Past classes/ });
    await p.goto(`${BASE}/class/${d.classId}`); await p.waitForFunction(() => Object.values(JSON.parse(localStorage.mockfs)).some((v) => v?.createdBy === 'class'));
    const [[key]] = await classChats(p), id = key.split('/')[1], l = await learner(s, BASE, 'Mia', false), mia = Object.entries((await fsOf(p))[key].names).find(([, n]) => /^Mia/.test(n))[0], dm = 'chats/dm_' + [mia, 'teacher1'].sort().join('_');
    await l.goto(`${BASE}/people?c=${id}`); await write(l, l.locator('.pp-main'), 'Is there homework?');
    await p.evaluate(([dm, mia, c]) => { const fs = JSON.parse(localStorage.mockfs); fs[dm] = { kind: 'dm', members: ['teacher1', mia], names: { teacher1: 'Arda', [mia]: 'Mia' }, roles: { teacher1: 'teacher', [mia]: 'learner' }, classId: c, createdBy: 'teacher1', at: 1, lastAt: 2, seen: { teacher1: 2 }, last: { text: 'Well done today', name: 'Arda', by: 'teacher1', mentions: [] } }; fs[dm + '/msgs/m1'] = { by: 'teacher1', name: 'Arda', role: 'teacher', at: 2, text: 'Well done today', content: null, blocks: 0, mentions: [] }; localStorage.mockfs = JSON.stringify(fs); }, [dm, mia, d.classId]);
    await p.bringToFront(); await p.goto(`${BASE}/people`); const row = side(p).getByRole('option', { name: /^A1 Evening/ }); await row.waitFor(); need(!await fold(p).count(), 'Past classes is there with nothing in it.');
    const unread = () => p.evaluate((k) => { const c = JSON.parse(localStorage.mockfs)[k]; return c.last?.by !== 'teacher1' && (c.seen?.teacher1 ?? 0) < c.lastAt; }, key); need(await unread(), 'The new message isn’t unread.');
    const shut = (want, k = key) => p.waitForFunction(([k, want]) => (JSON.parse(localStorage.mockfs)[k].shut?.why ?? '') === want, [k, want], { polling: 300 });
    // Archived: the question says what happens, and the chats are apart for both, only to read.
    await p.goto(`${BASE}/class/${d.classId}`); await p.getByRole('button', { name: 'Class actions' }).click(); await p.getByRole('menuitem', { name: /^Archive class/ }).click();
    await p.getByText(/People can only read the class’s chats, under Past classes in People/).waitFor(); await p.getByRole('dialog').getByRole('button', { name: 'Archive', exact: true }).click(); await shut('archived');
    await p.goto(`${BASE}/people`); await fold(p).waitFor(); need(await fold(p).getAttribute('aria-expanded') === 'false' && !await row.count() && !await p.getByRole('button', { name: /^Messages, \d/ }).count(), 'A past class’s chat is still with the others, or counts as unread.');
    if (axe) await axe(p, 'People with Past classes', out);
    await fold(p).click(); await row.click(); const main = p.locator('.pp-main'); await main.getByText('This class is archived. You can read this chat, but nobody can write in it.').waitFor(); await main.getByText('Is there homework?').waitFor();
    need(!await main.locator('.ProseMirror, .bub-tools').count() && !await main.getByRole('button', { name: /call$/i }).count(), 'Somebody can still write, react or call in a past class’s chat.'); if (axe) await axe(p, 'A chat of a past class', out);
    // Somebody else's message there can still be reported, with a mouse and on a phone.
    const theirs = main.locator('.bub').filter({ hasText: 'Is there homework?' }), size = p.viewportSize(); await theirs.getByText('Is there homework?').click({ button: 'right' }); await p.getByRole('menuitem', { name: 'Report this message…' }).waitFor(); need(!await p.getByRole('menuitem', { name: 'Reply' }).count(), 'A past class’s message has Reply.'); await p.keyboard.press('Escape');
    await p.setViewportSize({ width: 390, height: 844 }); await theirs.getByRole('button', { name: 'More for this message' }).press('Enter'); await p.locator('.bub-sheet').getByText('Report this message…').waitFor(); await p.keyboard.press('Escape'); await p.locator('.bub-sheet').waitFor({ state: 'detached' }); await p.setViewportSize(size);
    await l.goto(`${BASE}/people?c=${id}`); await l.locator('.pp-main').getByText('This class is archived. You can read this chat, but nobody can write in it.').waitFor(); need(!await l.locator('.pp-main .ProseMirror').count(), 'The learner can still write.');
    await l.locator('.pp-main .chat-acts').getByRole('button', { name: 'More', exact: true }).click(); await l.getByRole('menuitem', { name: 'Delete chat', exact: true }).waitFor(); need(!await l.getByRole('menuitem', { name: /for good/ }).count(), 'A learner is offered Delete for good.'); await l.keyboard.press('Escape');
    // On a phone, what a message opens from below has only what a reader can do.
    const wide = l.viewportSize(); await l.setViewportSize({ width: 390, height: 844 }); await l.locator('.pp-main .bub').filter({ hasText: 'Is there homework?' }).getByRole('button', { name: 'More for this message' }).press('Enter');
    const sheet = l.locator('.bub-sheet'); await sheet.getByText('Copy', { exact: true }).waitFor(); need(!await sheet.getByText('Report this message…').count(), 'Your own message can be reported.'); need(!await sheet.getByText('Reply', { exact: true }).count() && !await sheet.getByRole('group', { name: 'React' }).count(), 'A past class’s chat offers Reply or a reaction on a phone.');
    await l.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached' }); await l.setViewportSize(wide);
    // Restored: as it was, unread too.
    await p.bringToFront(); await p.goto(`${BASE}/class/${d.classId}`); await p.getByRole('button', { name: 'Restore class' }).click(); await shut('');
    await p.goto(`${BASE}/people`); await row.waitFor(); need(await unread() && !await fold(p).count(), 'The chat didn’t come back as it was.'); await l.locator('.pp-main .ProseMirror').first().waitFor();
    // Deleted: until when. The teacher and the learner each keep their own chat; a group is deleted for good, by the teacher.
    await p.goto(`${BASE}/class/${d.classId}`); await p.getByRole('button', { name: 'Class actions' }).click(); await p.getByRole('menuitem', { name: 'Delete class' }).click();
    const w = p.getByRole('dialog', { name: 'Delete class' }); await w.getByText(/Then we delete it for good, with its chats/).waitFor(); await w.getByLabel('Type the class name to confirm').fill('A1 Evening'); await w.getByRole('button', { name: 'Delete class' }).click(); await shut('deleted');
    await p.goto(`${BASE}/people?${new URLSearchParams({ c: dm.slice(6) })}`); await main.getByText(/^This class was deleted\. You can read this chat until \d+ [A-Z][a-z]+, but nobody can write in it\.$/).waitFor();
    await main.locator('.chat-acts').getByRole('button', { name: 'More', exact: true }).click(); need(!await p.getByRole('menuitem', { name: /for good/ }).count(), 'A teacher can delete a chat with a learner for both.'); await p.getByRole('menuitem', { name: 'Delete chat', exact: true }).click(); await p.getByText(/Mia keeps the chat, so its messages can still be reported\./).waitFor(); await p.getByRole('button', { name: 'Keep the chat' }).click();
    const trip = 'chats/g-trip'; await p.evaluate(([dm, trip]) => { const fs = JSON.parse(localStorage.mockfs); fs[trip] = { ...fs[dm], kind: 'group', title: 'The trip' }; fs[trip + '/msgs/m1'] = fs[dm + '/msgs/m1']; localStorage.mockfs = JSON.stringify(fs); }, [dm, trip]);
    await p.goto(`${BASE}/people?c=g-trip`); await main.locator('.chat-acts').getByRole('button', { name: 'More', exact: true }).click(); await p.getByRole('menuitem', { name: 'Delete for good…' }).click(); await p.getByText('Delete the chat “The trip” for good?').waitFor(); await p.getByRole('button', { name: 'Delete for good', exact: true }).click();
    await p.waitForFunction((k) => !Object.keys(JSON.parse(localStorage.mockfs)).some((x) => x === k || x.startsWith(k + '/')), trip, { polling: 300 }); need((await fsOf(p))[dm], 'The teacher and learner’s chat went.'); need((await fsOf(p))[key], 'Another chat went too.');
    // Restored again, and passed to somebody else: the teacher's chats with its learners are gone from People, and the learner keeps theirs to read.
    await p.evaluate(async ([C, k]) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'), { db } = await import('/src/lib/firebase.ts'); await updateDoc(doc(db, C), { status: 'active', deletedAt: null }); void k; }, [C]); await shut('');
    await p.evaluate(([dm, mia, c]) => { const fs = JSON.parse(localStorage.mockfs); fs[dm] = { kind: 'dm', members: ['teacher1', mia], names: { teacher1: 'Arda', [mia]: 'Mia' }, roles: { teacher1: 'teacher', [mia]: 'learner' }, classId: c, createdBy: 'teacher1', at: 1, lastAt: 2, seen: {}, last: { text: 'Hello', name: 'Arda', by: 'teacher1' } }; localStorage.mockfs = JSON.stringify(fs); }, [dm, mia, d.classId]);
    await p.evaluate(async (C) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'), { db } = await import('/src/lib/firebase.ts'); await updateDoc(doc(db, C), { teacherId: 'other-teacher', teacherName: 'Ben' }); }, C); await shut('left', dm);
    need(!(await fsOf(p))[dm].members.includes('teacher1') && !(await fsOf(p))[key].members.includes('teacher1'), 'A teacher who stopped teaching the class is still in its chats.');
    await p.goto(`${BASE}/people`); await side(p).waitFor(); await p.waitForTimeout(600); need(!await side(p).getByRole('option', { name: /Mia|A1 Evening/ }).count() && !await fold(p).count(), 'The chats are still in People.');
    await l.goto(`${BASE}/people?${new URLSearchParams({ c: dm.slice(6) })}`); await l.locator('.pp-main').getByText('Arda no longer teaches this class. You can read this chat, but nobody can write in it.').waitFor();
    return s;
  },
  'Phone: a teacher writes in the class chat while teaching, from Tools': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE); await teach(p, s.at); await here(p, d, { Mia: {}, Leo: {} });
    for (const [w, h] of [[390, 844], [844, 390], [320, 640]]) {
      const f = await device(s, w, h), tools = f.getByRole('group', { name: 'Teaching', exact: true }).getByRole('button', { name: /^Tools/ }), sheet = f.locator('.lc-sheet');
      await teachOnPhone(f, s.at); await tools.tap(); await f.getByRole('button', { name: /^Class chat/ }).tap(); await sheet.locator('.ProseMirror').waitFor(); await f.waitForTimeout(500);
      need(!(await f.evaluate(() => document.activeElement?.matches('.ProseMirror'))), 'The keyboard opens before the chat was read.');
      const words = `Two minutes left, ${w}.`; await sheet.locator('.ProseMirror').tap(); await f.keyboard.type(words); await sheet.locator('.chat-send').tap(); await sheet.locator('.bub.mine').filter({ hasText: words }).waitFor(); await f.evaluate(() => document.activeElement?.blur());
      await pick(f, sheet, 'Who can write in this lesson', 'Only teachers can write'); await until(f, 'who can write didn’t change', async () => (await sheet.textContent()).includes('Only teachers can write')); if (axe) await axe(f, `The class chat while teaching on a phone, ${w}`, out);
      if (process.env.SMOKE_SHOT) await f.screenshot({ path: `${process.env.SMOKE_SHOT}-teach-chat-${w}.png` });
      const wide = await f.evaluate(() => document.documentElement.scrollWidth - innerWidth); need(wide <= 0, `The page goes ${wide} px over the side at ${w}.`);
      await f.goBack(); await sheet.waitFor({ state: 'detached' }); await tools.waitFor();
      // A message that comes while the task shows: a dot on Tools, and its number in the row.
      const id = Object.entries(await fsOf(f)).find(([k, v]) => /^chats\/[^/]+$/.test(k) && v.createdBy === 'class' && v.classId === d.C.slice(8))?.[0]; need(id, 'No class chat.');
      await f.evaluate(([id, at]) => { const m = JSON.parse(localStorage.mockfs), x = { by: 'mia', name: 'Mia Chan', role: 'learner', at, text: 'Is it number four?', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Is it number four?' }] }] } }; m[`${id}/msgs/late`] = x; Object.assign(m[id], { lastAt: at, last: { id: 'late', ...x } }); localStorage.mockfs = JSON.stringify(m); }, [id, Date.now() + 2000]);
      await f.reload(); await f.getByRole('button', { name: /^Tools.*1 new in the class chat$/ }).tap(); await f.getByRole('button', { name: /^Class chat 1 new/ }).tap(); await sheet.getByText('Is it number four?').waitFor(); await f.context().close();
    }
    return s;
  },
  'Online lesson: the class chat is a tab beside the task, learners open the same chat, and the teacher chooses who writes': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE); await teach(p, s.at); await here(p, d, { Mia: {}, Leo: {} });
    const tab = p.locator('.rm-tablist [data-tab="chat"]'); await tab.waitFor(); await call(p); await tab.waitFor();
    need((await p.locator('.rm-tablist [role=tab]').allTextContents()).slice(0, 3).join() === 'People,Chat,Groups', 'The tabs aren’t in their order.');
    const l = await learner(s, BASE, 'Mia', true); await l.goto(`${BASE}/learn/${d.itemId}?task=meet-a`); await l.getByRole('button', { name: /^Class chat/ }).click();
    const sheet = l.locator('.lc-sheet'); await sheet.waitFor(); await write(l, sheet, 'Can I write the day only?'); await sheet.getByText('Today’s lesson').waitFor(); if (axe) await axe(l, 'The class chat in a lesson, on a phone', out);
    await p.bringToFront(); await p.locator('.rm-tablist [aria-label="Chat, 1 new"]').waitFor(); await tab.click(); const pane = p.locator('.lc-chat'); await pane.getByText('Can I write the day only?').waitFor(); await write(p, pane, 'Write the whole sentence, please.');
    if (axe) await axe(p, 'The class chat beside a lesson', out);
    await pick(p, pane, 'Who can write in this lesson', 'Only teachers can write'); await sheet.getByText('Only teachers can write here now.').waitFor(); await sheet.getByText('Write the whole sentence, please.', { exact: true }).waitFor();
    await pick(p, pane, 'Who can write in this lesson', 'Everyone can write'); await sheet.locator('.ProseMirror').waitFor();
    // Back to the lesson, and as it was: the class's own setting didn't change.
    await l.locator('.pho-x').click(); await sheet.waitFor({ state: 'detached' }); need((await fsOf(p))[d.C].messaging?.write !== 'teachers', 'The lesson’s choice changed the class’s own setting.');
    // The pane in a window of its own: the chat's lists and menus open there, by their buttons, not on the page behind.
    const [w] = await Promise.all([s.ctx.waitForEvent('page'), p.getByRole('button', { name: 'Open in a separate window' }).click()]);
    await w.locator('.rm-tablist [data-tab="chat"]').click(); const own = w.locator('.lc-chat'); await write(w, own, 'Two minutes left.');
    await pick(w, own, 'Who can write in this lesson', 'Only teachers can write');
    await own.locator('.chat-plus').click(); await w.getByRole('menu').waitFor(); need(!(await p.getByRole('menu').count()), 'The menu opened on the page behind the window.');
    const [button, menu, room] = [await own.locator('.chat-plus').boundingBox(), await w.getByRole('menu').boundingBox(), await w.evaluate(() => innerHeight)];
    need(menu.y >= 0 && menu.y + menu.height <= room && Math.abs(menu.x - button.x) < 40, `The menu isn’t by its button: ${JSON.stringify([button, menu, room])}`);
    await w.keyboard.press('ArrowDown'); await w.keyboard.press('Escape'); await w.getByRole('menu').waitFor({ state: 'detached' });
    await own.locator('.chat-emoji').click(); const emoji = w.getByRole('dialog', { name: 'Emoji', exact: true }); await emoji.getByRole('option').first().waitFor(); const e = await emoji.boundingBox(), wide = await w.evaluate(() => innerWidth);
    need(e.x >= 0 && e.y >= 0 && e.x + e.width <= wide && e.y + e.height <= room, `The emoji aren’t whole in the window: ${JSON.stringify([e, wide, room])}`); await w.keyboard.press('Escape'); await emoji.waitFor({ state: 'detached' }); await w.close();
    return s;
  },
  'Classroom lesson: no class chat beside it, and Messages is where it was': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE); await p.evaluate(([C, i]) => { const fs = JSON.parse(localStorage.mockfs); fs[`${C}/items/${i}`].mode = 'devices'; localStorage.mockfs = JSON.stringify(fs); }, [d.C, d.itemId]);
    await teach(p, s.at, null); await p.locator('.rm-tablist [role=tab]').first().waitFor(); need(!await p.locator('.rm-tablist [data-tab="chat"]').count(), 'A classroom lesson has a Chat tab.');
    const l = await learner(s, BASE, 'Mia', true); await l.goto(`${BASE}/learn/${d.itemId}?task=meet-a`); await l.getByRole('link', { name: /^Messages/ }).waitFor(); need(!await l.getByRole('button', { name: /^Class chat/ }).count(), 'A learner in the classroom is offered the lesson chat.');
    return s;
  },
});
