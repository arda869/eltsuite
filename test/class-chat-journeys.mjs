// Messages and Discussion in Class settings and in an organisation's rules, the chat every class has, and that chat
// beside an online lesson.
import { fillNewClass } from './make-class.mjs';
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
    await box.getByText('Harbour School chooses which you can use').first().waitFor(); await box.getByText('Set by Harbour School').first().waitFor();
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
    let c = await make('Tuesday club', 'Under 13'); need(c.ages === 'under13' && c.messaging.mode === 'teacher' && c.messaging.write === 'teachers' && c.messaging.no.includes('voice') && c.discussion.learnersStart === false, 'A class for under 13s starts differently: ' + JSON.stringify(c.messaging));
    // Another answer later changes nothing by itself; the starting settings are offered, with what they change.
    let box = await settings(p, 'Messages'); await pick(p, box, 'Learners’ ages', '13 to 17'); await box.getByText('Your settings haven’t changed.', { exact: false }).waitFor(); await box.getByText('Learners can message: teachers, and groups I make').waitFor();
    await box.getByRole('button', { name: 'Use the starting settings for 13 to 17s' }).click(); await box.locator('.ca-offer').waitFor({ state: 'detached' }); await box.getByRole('button', { name: 'Save changes' }).click(); await box.waitFor({ state: 'detached' });
    c = await made('Tuesday club'); need(c.ages === 'teens' && c.messaging.mode === 'groups' && c.messaging.no.join() === 'files' && c.discussion.learnersStart === true, 'The starting settings weren’t used.');
    // An older class: no answer, and nothing about it changes.
    await p.goto(`${BASE}/class/${d.classId}`); box = await settings(p, 'Messages'); await box.getByText('Not chosen').waitFor(); need(!await box.locator('.ca-offer').count(), 'An older class is asked for the ages.'); await p.keyboard.press('Escape');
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
    await say({ messaging: { write: 'teachers' } }); await theirs.getByText('Only teachers can write here now.').waitFor(); need(!await theirs.locator('.ProseMirror').count(), 'The writing box is still there.');
    // Outside the times: when they can write again, in plain words.
    const min = new Date().getUTCHours() * 60 + new Date().getUTCMinutes(), later = min < 1300 ? [min + 60, min + 120] : [60, 120], y = Object.fromEntries([0, 1].map((i) => [new Date().getUTCFullYear() + i, [0, 4e12, 0, 4e12, 0]]));
    await say({ messaging: { hours: { from: later[0], to: later[1], tz: 'UTC', y } } }); await theirs.getByText(/^You can write from \d+:\d\d/).waitFor();
    // What the class doesn't send isn't offered, and a link says so instead of going.
    await say({ messaging: { no: ['pictures', 'gifs', 'voice', 'questions', 'links'] } }); await theirs.locator('.ProseMirror').waitFor(); need(!await theirs.locator('.chat-gif').count(), 'GIFs are still offered.');
    await theirs.locator('.ProseMirror').first().click(); await l.keyboard.type('See https://example.com'); await theirs.locator('.chat-send').click(); await theirs.getByText('You can’t send links in this class.').waitFor();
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
    await pick(p, pane, 'Who can write in this lesson', 'Only teachers can write'); await sheet.getByText('Only teachers can write here now.').waitFor(); await sheet.getByText('Write the whole sentence, please.').waitFor();
    await pick(p, pane, 'Who can write in this lesson', 'Everyone can write'); await sheet.locator('.ProseMirror').waitFor();
    // Back to the lesson, and as it was: the class's own setting didn't change.
    await l.locator('.pho-x').click(); await sheet.waitFor({ state: 'detached' }); need(!(await fsOf(p))[d.C].messaging?.write, 'The lesson’s choice changed the class’s own setting.');
    return s;
  },
  'Classroom lesson: no class chat beside it, and Messages is where it was': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE); await p.evaluate(([C, i]) => { const fs = JSON.parse(localStorage.mockfs); fs[`${C}/items/${i}`].mode = 'devices'; localStorage.mockfs = JSON.stringify(fs); }, [d.C, d.itemId]);
    await teach(p, s.at); await p.locator('.rm-tablist [role=tab]').first().waitFor(); need(!await p.locator('.rm-tablist [data-tab="chat"]').count(), 'A classroom lesson has a Chat tab.');
    const l = await learner(s, BASE, 'Mia', true); await l.goto(`${BASE}/learn/${d.itemId}?task=meet-a`); await l.getByRole('link', { name: /^Messages/ }).waitFor(); need(!await l.getByRole('button', { name: /^Class chat/ }).count(), 'A learner in the classroom is offered the lesson chat.');
    return s;
  },
});
