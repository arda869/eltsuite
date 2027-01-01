// What an organisation's teachers and admins do in a week: a file put in the library and given to a class in one go, an app
// turned off, a limit that is nearly full, a class deleted by accident, and a teacher who has left. Journeys of test/smoke.mjs.
// The stand-ins have no access rules: who may do what is checked in test/file-access.mjs and test/org-leaver.mjs.
import assert from 'node:assert/strict';
import { asMia } from './alone-in-class.mjs';

const store = (p) => p.evaluate(() => JSON.parse(localStorage.mockfs));
const until = async (p, what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) { const x = await f().catch(() => 0); if (x) return x; } assert.fail(what); };
const WIDE = { width: 1440, height: 900 };
// SMOKE_SHOT=<folder/> keeps pictures, and SMOKE_SCALE=2 makes them twice as sharp.
const pic = async (p, name) => { if (process.env.SMOKE_SHOT) { await p.waitForTimeout(700); await p.screenshot({ path: `${process.env.SMOKE_SHOT}${name}.png` }); } };

/** Harbour School. Lena keeps two folders in its library: Arda may put files in the first and only open those in the second. */
async function school(p, BASE, more = '') {
  await p.setViewportSize(WIDE);
  await p.goto(`${BASE}/dev.html?seed&colleagues&as=teacher`); await p.waitForFunction(() => window.__mockDone && !!localStorage.getItem('mockcolleagues'), null, { timeout: 60000 });
  const d = await p.evaluate(async (more) => {
    const { newMini } = await import('/src/minigames/model.ts');
    const fs = JSON.parse(localStorage.mockfs), d = JSON.parse(localStorage.mockdemo), at = { __ts: Date.now() }, arda = (role) => ({ teacher1: { role, name: 'Arda', kind: 'teacher' } });
    fs[`classes/${d.classId}`].name = 'B1 Afternoon'; fs['orgs/o1'].drives = { main: { name: 'General', quotaGb: 5 } };
    for (const [k, v] of Object.entries(fs)) if (k.startsWith('classes/') && v.title === 'Pack test') v.title = 'Stories from a trip';
    const folder = (id, name, role) => { fs[`sharedFolders/${id}`] = { owner: 't-lena', ownerName: 'Lena Park', name, org: 'o1', drive: 'main', access: { all: role, tags: {}, people: {} }, members: arda(role), memberIds: ['teacher1'] }; };
    folder('lib1', 'B1 worksheets', 'edit'); folder('lib2', 'Placement tests', 'view');
    const file = (id, kind, title, extra = {}) => { fs[`sharedDocs/${id}`] = { owner: 't-lena', ownerName: 'Lena Park', kind, title, docKey: id, folder: 'lib1', members: arda('edit'), memberIds: ['teacher1'], size: 900, createdAt: at, updatedAt: at, ...extra }; };
    file('sch-doc', 'doc', 'How to write a postcard'); file('sch-flash', 'flash', 'Weather words', { flash: { answers: 'whole' } });
    fs['sharedDocs/sch-flash/cards/c1'] = { order: 1, f: { word: 'windy', meaning: 'with a lot of wind' } };
    file('sch-game', 'minigame', 'Travel quiz', { mini: newMini('bridge') });
    new Function('fs', 'd', more)(fs, d); localStorage.mockfs = JSON.stringify(fs);
    return { ...d, C: `classes/${d.classId}`, name: fs[`classes/${d.classId}`].name };
  }, more);
  return d;
}
const newMenu = async (p) => { await p.getByRole('button', { name: /^\+? ?New$/ }).first().click(); const m = p.getByRole('menu').last(); await m.getByRole('menuitem').first().waitFor(); return (await m.getByRole('menuitem').allInnerTexts()).map((x) => x.trim()); };
const ofDoc = (fs, id) => Object.entries(fs).filter(([k, v]) => /^sharedDocs\/[^/]+$/.test(k) && v.title === fs[`sharedDocs/${id}`].title && v.owner === 'teacher1');

async function library(s, BASE, axe) {
  const { p } = s, d = await school(p, BASE), home = `${BASE}/class/${d.classId}`;
  // + New in the folder uploads straight into it, as the folder's owner's file.
  await p.goto(`${BASE}/my-files?library=lib1`); await p.getByText('How to write a postcard').first().waitFor();
  assert.ok((await newMenu(p)).includes('Upload files…'), 'no Upload files…'); await pic(p, '4-library-new'); await p.keyboard.press('Escape');
  await p.getByLabel('Upload files to B1 worksheets').setInputFiles({ name: 'Weather worksheet.txt', mimeType: 'text/plain', buffer: Buffer.from('1 It is windy in ____.') });
  const [key, up] = await until(p, 'the file is not in the folder', async () => Object.entries(await store(p)).find(([k, v]) => /^sharedDocs\/[^/]+$/.test(k) && v.title?.startsWith('Weather worksheet') && v.size > 0));
  assert.deepEqual([up.owner, up.folder, up.uploadStatus, up.kind], ['t-lena', 'lib1', 'ready', 'file']);
  const row = p.locator('main').getByText(/^Weather worksheet/).first(); await row.waitFor();

  // Its menu gives it to a class. The class gets a copy from My Files, and the window says so.
  await row.click({ button: 'right' }); await p.getByRole('menuitem', { name: 'Add to a class…' }).waitFor(); await axe(p, 'A school file’s menu'); await pic(p, '4-library-menu'); await p.getByRole('menuitem', { name: 'Add to a class…' }).click();
  const win = p.getByRole('dialog').last(); await win.getByText(/A copy goes in My Files, and the class uses that copy\./).waitFor();
  await win.getByRole('checkbox', { name: new RegExp(d.name) }).or(win.locator('.xt-classes').getByText(d.name)).first().click();
  await pic(p, '4-library-add'); await win.getByRole('button', { name: /^Add/ }).last().click();
  await until(p, 'the file is not in the class', async () => Object.entries(await store(p)).some(([k, v]) => k.startsWith(d.C + '/items/') && k.split('/').length === 4 && v.title?.startsWith('Weather worksheet')));
  assert.equal(ofDoc(await store(p), key.split('/')[1]).length, 1, 'there is not one copy in My Files'); await p.keyboard.press('Escape');

  // From the class: each window of Add has the school's files under its name, beside the teacher's own.
  await p.goto(home); const add = async (what) => { await p.getByRole('button', { name: 'Add', exact: true }).click(); await p.getByRole('menuitem', { name: what, exact: true }).click(); return p.getByRole('dialog').last(); };
  let w = await add('Collab document'); await w.getByText('How to write a postcard').waitFor(); await w.getByText('Harbour School', { exact: false }).first().waitFor();
  await w.getByRole('radio', { name: /How to write a postcard/ }).click(); await w.getByText(/A copy goes in My Files/).waitFor(); await axe(p, 'Add a document, with the school’s files'); await pic(p, '4-class-add'); await p.keyboard.press('Escape'); await w.waitFor({ state: 'detached' });
  w = await add('Minigame'); await w.getByText('Travel quiz').waitFor(); await p.keyboard.press('Escape'); await w.waitFor({ state: 'detached' });
  w = await add('Flashcards'); await w.getByText('Weather words').waitFor(); await w.locator('.deck-from, .deck-pick-l').first().waitFor(); await p.keyboard.press('Escape');

  // A folder they can only look in takes nothing.
  await p.goto(`${BASE}/my-files?library=lib2`); await p.getByRole('heading', { name: 'Placement tests' }).first().waitFor(); await p.waitForTimeout(600);
  assert.equal(await p.getByLabel('Upload files to Placement tests').count(), 0, 'a folder to look in takes files');
}

async function appOff(s, BASE, axe) {
  const { p } = s, d = await school(p, BASE, `fs['orgs/o1'].adminEmails.push('teacher@example.com'); fs['sharedDocs/mine'] = { ...fs['sharedDocs/sch-game'], title: 'Revision quiz', owner: 'teacher1', ownerName: 'Arda', folder: '', members: {}, memberIds: [], docKey: 'mine' };`);
  // The question says what stops and what goes on.
  await p.goto(`${BASE}/org-admin?tab=rules`); await p.getByRole('switch', { name: 'Minigames' }).first().click();
  const ask = p.getByRole('dialog', { name: /^Turn Minigames off for/ }); await ask.getByText(/Teachers can’t open Minigames or make new ones until you turn Minigames on again\. Minigames they’ve already made still open, in classes and from saved links\./).waitFor(); await axe(p, 'Turning an app off'); await pic(p, '2-app-off-question');
  await ask.getByRole('button', { name: 'Turn Minigames off' }).click(); await until(p, 'Minigames is still on', async () => (await store(p))['orgs/o1'].policy?.apps?.minigames === false);
  const without = async (where) => { const l = await newMenu(p); assert.ok(l.length > 2 && !l.some((x) => /^Minigame/.test(x)), `${where}: ${l.join(', ')}`); };
  await p.goto(`${BASE}/my-files`); await p.getByText('Revision quiz').first().waitFor(); await without('My Files'); await pic(p, '2-my-files-new'); await p.keyboard.press('Escape');
  await p.goto(`${BASE}/my-files?library=lib1`); await p.getByText('Travel quiz').first().waitFor(); await without('The library');
  await p.goto(`${BASE}/class/${d.classId}`); await p.getByRole('button', { name: 'Add', exact: true }).click(); await p.getByRole('menuitem', { name: 'Collab document', exact: true }).waitFor();
  assert.equal(await p.getByRole('menuitem', { name: /Minigame/ }).count(), 0, 'Add in the class has Minigame'); await pic(p, '2-class-add'); await p.keyboard.press('Escape');
  // One that is there already still opens.
  await p.goto(`${BASE}/doc/mine`); await until(p, 'a minigame made before doesn’t open', () => p.evaluate(() => document.body.innerText.includes('Revision quiz') || [...document.querySelectorAll('input')].some((e) => e.value === 'Revision quiz'))); assert.equal(await p.getByText(/turned off|isn’t available/).count(), 0, 'a minigame made before doesn’t open');
}

async function limits(s, BASE, axe) {
  const { p } = s; await school(p, BASE, `const o = fs['orgs/o1']; o.adminEmails.push('teacher@example.com'); const n = Object.keys(o.teachers).length; o.limits = { teachers: n + 2 };
    fs['orgInvites/w1'] = { org: 'o1', orgName: 'Harbour School', email: 'nora@harbour.example', name: 'Nora Blum', status: 'pending', createdAt: { __ts: Date.now() } };`);
  await p.goto(`${BASE}/org-admin?tab=invites`); await p.getByRole('button', { name: 'Invite teachers' }).first().click();
  const w = p.getByRole('dialog', { name: /Invite/ }); await w.getByRole('textbox', { name: 'Name 1' }).waitFor(); await until(p, 'the cursor is not in Name', () => w.getByRole('textbox', { name: 'Name 1' }).evaluate((e) => e === document.activeElement), 5000);
  await w.getByText('1 invitation is already waiting, so you can invite 1 more.', { exact: false }).waitFor();
  const fill = async (i, name, mail) => { const box = w.getByRole('textbox', { name: `Name ${i}` }); if (!await box.count()) await w.getByRole('button', { name: /Add another/ }).click(); await box.fill(name); await w.getByRole('textbox', { name: `Email ${i}` }).fill(mail); };
  await fill(1, 'Ines Costa', 'ines@harbour.example'); await fill(2, 'Paul Reed', 'paul@harbour.example');
  const box = w.getByRole('status'); await box.getByText('There’s room for 1 more teacher', { exact: true }).waitFor(); await box.getByText('Harbour School’s limit is 9. It has 7 teachers, and 1 invitation is waiting. Take one name out here, cancel the waiting invitation, or ask ELT Suite to raise the limit.').waitFor(); assert.equal(await w.getByText(/teachers ready|has room for/).count(), 0); await axe(p, 'Inviting more teachers than there is room for'); await pic(p, '5-invite');
  assert.ok(await w.getByRole('button', { name: /^(Send|Invite)/ }).last().isDisabled(), 'more invitations than places can be sent');
  // A wrong address on the one that waits: a new invitation goes out, and the old link opens nothing.
  await p.goto(`${BASE}/org-admin?tab=invites`); await p.getByRole('button', { name: 'More for Nora Blum' }).click(); await p.getByRole('menuitem', { name: 'Change name or email…' }).click();
  const c = p.getByRole('dialog', { name: 'Change the invitation' }); assert.ok(await c.getByRole('button', { name: 'Send new invitation' }).isDisabled(), 'the same invitation can be sent again as another'); await c.getByRole('textbox', { name: 'Email 1' }).fill('nora.blum@harbour.example');
  await axe(p, 'Changing an invitation'); await pic(p, '9-change-invitation'); await c.getByRole('button', { name: 'Send new invitation' }).click(); await p.getByText('The new invitation is on its way. The old link has stopped working.').waitFor();
  const asked = Object.entries(await store(p)).filter(([k]) => /^orgInvites\//.test(k)); assert.deepEqual(asked.map(([, v]) => [v.email, v.name, v.status]), [['nora.blum@harbour.example', 'Nora Blum', 'pending']]); assert.notEqual(asked[0][0], 'orgInvites/w1');
  await p.getByRole('button', { name: 'More for Nora Blum' }).click(); await p.getByRole('menuitem', { name: 'Cancel the invitation' }).click(); await p.getByRole('button', { name: 'Keep it' }).click();
  await p.evaluate(() => { const fs = JSON.parse(localStorage.mockfs), o = fs['orgs/o1']; o.limits = { teachers: Object.keys(o.teachers).length + 1 }; localStorage.mockfs = JSON.stringify(fs); });
  await p.goto(`${BASE}/org-admin`); await p.getByText('No room for more teachers').waitFor(); await p.getByText('Harbour School has 7 of 8 teachers, and 1 invitation is waiting. You can ask ELT Suite to raise the limit.').waitFor(); await axe(p, 'The Overview with a full limit'); await pic(p, '7-overview');
}

async function deleted(s, BASE) {
  const { p } = s, d = await school(p, BASE), live = async () => (await store(p))[d.C].status !== 'deleted';
  await p.goto(`${BASE}/class/${d.classId}`); await p.getByRole('button', { name: 'Class actions' }).click(); await p.getByRole('menuitem', { name: 'Delete class' }).click();
  const w = p.getByRole('dialog', { name: 'Delete class' }); await w.getByLabel('Type the class name to confirm').fill(d.name); await w.getByRole('button', { name: /^Delete/ }).last().click();
  await until(p, 'the class is not deleted', async () => !(await live())); await p.getByText(`${d.name} is in Recently deleted.`).waitFor(); await pic(p, '8-deleted');
  await p.getByRole('button', { name: 'Undo' }).click(); await until(p, 'Undo did not bring the class back', live);
}

async function left(s, BASE, axe) {
  const { p } = s; await school(p, BASE, `delete fs['orgs/o1'].teachers.teacher1; fs['accounts/teacher1'] = { ...fs['accounts/teacher1'], org: null }; fs['reportNews/left_o1_teacher1'] = { to: 'teacher1', kind: 'left', school: 'Harbour School', at: Date.now() };`);
  await p.goto(`${BASE}/`); const w = p.getByRole('dialog').or(p.getByRole('alertdialog')).filter({ hasText: 'You’re not one of Harbour School’s teachers any more' }); await w.waitFor(); await axe(p, 'A teacher who has left'); await pic(p, '8-left');
  await w.getByRole('button').last().click(); await until(p, 'the notice is still there', async () => !(await store(p))['reportNews/left_o1_teacher1']);
  await p.goto(`${BASE}/classes`); await p.getByRole('heading').first().waitFor(); await p.waitForTimeout(1200); assert.equal(await w.count(), 0, 'it is said twice');
}

/** A co-teacher marked Mia's writing: she is told his name, not that of the teacher whose class it is. */
async function whoMarked(s, BASE) {
  const { p } = s, d = await school(p, BASE), M = await asMia(p.context(), BASE); await M.setViewportSize(WIDE);
  const uid = await M.evaluate(() => sessionStorage.getItem('mockuid'));
  await p.evaluate(({ C, uid }) => {
    const fs = JSON.parse(localStorage.mockfs), like = Object.entries(fs).find(([k]) => k.startsWith(C + '/items/') && k.split('/').length === 4)[1], now = Date.now();
    fs[`${C}/items/wr`] = { ...like, title: 'A letter to a friend', type: 'lesson', hidden: false, order: 200, units: undefined };
    fs[`${C}/items/wr/tasks/wr1`] = { kind: 'task', title: 'Write a letter', instructions: 'Write to a friend about your holiday.', order: 1, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'writing', attrs: { id: 'w', lines: 5 } }] } };
    fs[`${C}/items/wr/tasks/wr1/private/key`] = { w: { kind: 'writing' } };
    const mine = Object.entries(fs).find(([k, v]) => k.startsWith(C + '/learners/') && v.uid === uid);
    fs[`${C}/answers/wr1_${uid}`] = { itemId: 'wr', taskId: 'wr1', learnerUid: uid, learnerId: mine?.[0].split('/').pop() ?? '', checked: true, submittedAt: now, responses: { w: 'Dear Ana, last summer we went to the sea with my family.' }, marks: { w: { score: 4, max: 5, comment: 'A lovely start.', by: 'Tomás Rivera' } } };
    localStorage.mockfs = JSON.stringify(fs);
  }, { C: d.C, uid });
  // The window that asks for a picture on a first visit is put off when it comes.
  await M.goto(`${BASE}/`); await M.getByRole('button', { name: 'Later', exact: true }).click({ timeout: 8000 }).catch(() => {}); const card = M.locator('.lh-carry.is-read'); await card.getByText(/^Tomás/).first().waitFor(); assert.doesNotMatch(await card.innerText(), /Arda/); await pic(M, '1-home');
  await card.click(); await M.getByText('A lovely start.').first().waitFor(); await M.locator('.frame-foot').getByText(/^Tomás.* has looked at your writing$/).waitFor(); await pic(M, '1-marked'); await M.close();
}

/** Teacher's notes say who reads them: the class's teachers, who may be more than one, or whoever can open the lesson. */
async function whoReads(s, BASE, axe) {
  const { p } = s, d = await school(p, BASE), item = Object.keys(await store(p)).find((k) => k.startsWith(d.C + '/items/') && k.split('/').length === 4).split('/').pop();
  await p.goto(`${BASE}/class/${d.classId}/lesson/${item}`); const says = p.getByText('Only teachers of this class see these', { exact: true });
  await says.or(p.getByRole('button', { name: /^Notes/ })).first().waitFor(); if (!await says.count()) await p.getByRole('button', { name: /^Notes/ }).first().click();
  await says.scrollIntoViewIfNeeded(); await axe(p, 'A lesson with teacher’s notes'); await pic(p, '3-notes'); assert.equal(await p.getByText(/Only you see/).count(), 0);
}

export const schoolJourneys = {
  'Teacher’s notes say which teachers can read them': whoReads,
  'An organisation’s file: uploaded to the library, then given to a class from its menu and from the class': library,
  'An app turned off for an organisation: nothing new of its kind can be made, and what was made still opens': appOff,
  'An organisation’s limits: waiting invitations take a place, and the Overview says when one is nearly full': limits,
  'A class deleted by accident comes back with Undo': deleted,
  'A teacher who was taken out of an organisation is told once': left,
  'A learner is told the name of the teacher who marked their writing': whoMarked,
};
