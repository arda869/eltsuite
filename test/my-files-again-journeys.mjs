// What a teacher met in Search, My Files and shared folders: the words in a lesson, files already there going into a shared
// folder, and who a document belongs to. Journeys of test/smoke.mjs. SMOKE_SHOT=<folder/> keeps pictures.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { world } from './next-lesson-journeys.mjs';

const DESK = { width: 1440, height: 900 };
const pic = async (p, name) => {
  if (!process.env.SMOKE_SHOT) return;
  const { width, height } = p.viewportSize(), phone = width < 600, cdp = await p.context().newCDPSession(p), sharp = (deviceScaleFactor) => cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
  await sharp(phone ? 3 : 2); await p.waitForTimeout(700); const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${process.env.SMOKE_SHOT}${name}.png`, Buffer.from(data, 'base64')); await sharp(0); await cdp.detach();
};
const until = async (p, what, f, ms = 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(150)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`.slice(0, 1500)); };
const stored = (p) => p.evaluate(() => JSON.parse(localStorage.mockfs));
/** Their own files: `more` puts them in, with file(id, kind, title, …) and task(path, id, order, title, text). */
const files = async (s, more) => { await s.p.setViewportSize(DESK); return world(s, `
  for (const k of Object.keys(fs)) if (k.startsWith('sharedDocs/') || k.startsWith('sharedFolders/')) delete fs[k];
  const P = (text) => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }), doc = (...content) => ({ type: 'doc', content }), when = (at) => ({ __ts: +new Date(at) });
  const file = (id, kind, title, more = {}) => { fs['sharedDocs/' + id] = { kind, title, owner: 'teacher1', ownerName: 'Teacher', path: '', docKey: 'k' + id, members: {}, memberIds: [], createdAt: when('2027-03-01T10:00'), updatedAt: when('2027-03-01T10:00'), ...more }; };
  const task = (path, id, order, title, text, more = {}) => { fs[path + '/tasks/' + id] = { kind: 'task', title, instructions: '', content: doc(P(text)), order, hidden: false, locked: false, ...more }; };
  ${more}`); };
const look = async (p, words) => { if (!(await p.locator('.sp-input').count())) await p.keyboard.press('ControlOrMeta+k'); await p.locator('.sp-input').fill(words); };

/** A sentence in a lesson finds it, in a class or among the files, and opens it at its task. */
async function lessonWords(s, BASE, axe) {
  const { p } = s, d = await files(s, `file('ferry', 'lesson', 'Snakes and ladders', { standaloneLesson: true }); task('sharedDocs/ferry', 'a', 0, 'Warm-up', 'Talk to your partner.'); task('sharedDocs/ferry', 'b', 1, 'Tell a story', 'My grandmother once missed the last ferry.');
    fs['sharedDocs/ferry/taskNotes/b'] = { text: 'notes about penguins' };
    task(C + '/items/job', 'two', 1, 'Say when', 'I met him at the harbour.', { hidden: true });`);
  const notes = p.locator('.sp-row');
  // Lessons from before their words were kept are found too, a moment later, and nothing of them goes where a learner may look.
  await p.goto(`${BASE}/my-files`); await p.locator('.sp-pill').first().waitFor();
  await look(p, 'missed the last ferry'); const row = notes.filter({ hasText: 'Snakes and ladders' }); await row.locator('.sp-snip mark').filter({ hasText: 'missed the last ferry' }).waitFor({ timeout: 30000 });
  assert.match(await row.locator('.sp-snip').innerText(), /My grandmother once missed the last ferry\./);
  await p.getByRole('button', { name: 'Lessons', exact: true }).click(); await row.waitFor(); await axe(p, 'Search, a sentence in a lesson'); await pic(p, 'search-lesson-words');
  await look(p, 'penguins'); await p.getByText('Nothing found for “penguins”', { exact: false }).waitFor({ timeout: 20000 });
  await look(p, 'met him at the harbour'); await notes.filter({ hasText: 'A job interview' }).locator('.sp-snip').waitFor({ timeout: 30000 });
  await until(p, 'its words are beside its plan, and nowhere else', async () => { const all = await stored(p), at = Object.keys(all).filter((k) => JSON.stringify(all[k]).includes('met him at the harbour')); return at.sort().join() === [`${d.C}/items/job/private/words`, `${d.C}/items/job/tasks/two`].join() || at; });
  await notes.filter({ hasText: 'A job interview' }).click(); await p.locator('.task-row[aria-current], .task-row.on, .task-row.selected').filter({ hasText: 'Say when' }).first().waitFor({ timeout: 30000 });
  await p.getByText('I met him at the harbour.').first().waitFor();
  // What is written now is found a few seconds later, with no reload.
  await p.goto(`${BASE}/doc/ferry?task=b`); const text = p.locator('.ProseMirror').filter({ hasText: 'My grandmother' }).first(); await text.click({ timeout: 60000 }); await p.keyboard.press('ControlOrMeta+End'); await p.keyboard.type(' She slept in a teahouse.');
  await until(p, 'the new words are kept', async () => JSON.stringify((await stored(p))['sharedDocs/ferry/private/words'] ?? null).includes('teahouse'), 40000);
  assert.ok((await stored(p))['sharedDocs/ferry'].searchAt > 0);
  await p.goto(`${BASE}/my-files`); await p.locator('.sp-pill').first().waitFor(); await look(p, 'slept in a teahouse'); await row.locator('.sp-snip').waitFor({ timeout: 20000 });
  await p.keyboard.press('Escape');
}

/** A PDF's own words are found once it is uploaded. */
async function pdfWords(s, BASE) {
  const { p } = s; await files(s, ''); const { PDFDocument } = await import('pdf-lib'), pdf = await PDFDocument.create(); pdf.addPage([400, 300]).drawText('The harbour master kept a lantern.', { x: 20, y: 200, size: 12 }); pdf.addPage([400, 300]).drawText('Nobody saw the lighthouse.', { x: 20, y: 200, size: 12 });
  await p.goto(`${BASE}/my-files`); await p.getByRole('button', { name: '+ New' }).first().click(); const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('menuitem', { name: 'Upload files…' }).click()]);
  await chooser.setFiles({ name: 'story.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) });
  await until(p, 'its words are kept', async () => { const all = await stored(p), at = Object.keys(all).filter((k) => k.endsWith('/index/text')); return at.length === 1 && /harbour master kept a lantern\.\n.*lighthouse/s.test(all[at[0]].text) && all[at[0].replace('/index/text', '')].searchAt > 0 || at.map((k) => all[k]); }, 40000);
  await p.goto(`${BASE}/my-files`); await p.locator('.sp-pill').first().waitFor(); await look(p, 'saw the lighthouse'); await p.locator('.sp-row').filter({ hasText: 'story' }).locator('.sp-snip mark').filter({ hasText: 'saw the lighthouse' }).waitFor({ timeout: 20000 }); await pic(p, 'search-pdf-words'); await p.keyboard.press('Escape');
}

/** Files already there go into a shared folder, and a colleague's document in it stays the colleague's. */
async function sharedFolder(s, BASE, axe) {
  const { p } = s; await files(s, `file('plan', 'doc', 'Term plan'); file('quiz', 'lesson', 'Quiz night', { standaloneLesson: true }); file('extra', 'doc', 'Extra reading');
    fs['users/t-tomas'] = { ...fs['users/t-tomas'], role: 'teacher', displayName: 'Tomás Silva' };
    fs['sharedFolders/F'] = { owner: 'teacher1', ownerName: 'Arda', name: 'Year 9 team', members: { 't-tomas': { role: 'edit', name: 'Tomás Silva', kind: 'teacher' } }, memberIds: ['t-tomas'] };
    fs['sharedDocs/old'] = { ...fs['sharedDocs/extra'], title: 'Made before', docKey: 'kold', createdBy: 't-tomas', folder: 'F', folderNoted: 'F', members: { 't-tomas': { role: 'edit', name: 'Tomás Silva', kind: 'teacher', viaFolder: 'F' } }, memberIds: ['t-tomas'] };`);
  const at = async (id) => (await stored(p))['sharedDocs/' + id], tile = (name) => p.locator('[data-sel]').filter({ hasText: name }).first(), row = (name) => p.getByRole('menuitem', { name, exact: true }), box = p.getByRole('dialog');
  await p.goto(`${BASE}/my-files?show=files`); await tile('Term plan').click({ button: 'right' }); await row('Move to…').click();
  await box.getByRole('button', { name: /Year 9 team/ }).click(); await box.getByText('Tomás Silva will be able to open and change it.').waitFor(); await axe(p, 'Move to a shared folder'); await pic(p, 'move-to-shared'); await box.getByRole('button', { name: 'Move here' }).click();
  await until(p, 'it is in the folder, and still this teacher’s', async () => { const d = await at('plan'); return d.folder === 'F' && d.owner === 'teacher1' && d.memberIds.join() === 't-tomas' || d; });
  await p.getByRole('button', { name: 'Undo' }).click(); await until(p, 'Undo takes it out', async () => { const d = await at('plan'); return !d.folder && !d.memberIds.length || d; });
  // Cut, then pasted in the folder: it says who will see it first.
  await tile('Quiz night').click(); await p.keyboard.press('ControlOrMeta+x'); await p.getByText('1 item is ready to move.').waitFor();
  const shared = p.getByRole('button', { name: 'Shared', exact: true }).first(); await shared.click(); await p.getByRole('tab', { name: 'By me' }).click(); await p.locator('.fd-panel [data-sel]').filter({ hasText: 'Year 9 team' }).dblclick(); await p.locator('.fd-people').waitFor();
  await p.keyboard.press('ControlOrMeta+v'); await box.getByText('Tomás Silva will be able to open and change it.', { exact: false }).waitFor(); await pic(p, 'paste-in-shared'); await box.getByRole('button', { name: 'Move here' }).click();
  await until(p, 'pasted', async () => (await at('quiz')).folder === 'F'); await tile('Quiz night').waitFor(); await pic(p, 'shared-folder');
  // Shared on the left goes to Shared. The folder's menu has Rename.
  await p.getByRole('button', { name: 'Folder actions' }).click(); await row('Rename').click(); await until(p, 'the name is ready to change', () => p.evaluate(() => document.activeElement?.classList.contains('fd-rename') || document.activeElement?.className)); await p.keyboard.press('Escape');
  await shared.click(); await p.getByRole('tab', { name: 'By me' }).waitFor();
  // The colleague makes a document in it: theirs, to name, take out and delete.
  await p.evaluate(() => { const all = JSON.parse(localStorage.mockauth); all['t-tomas'] = { ...all.teacher1, uid: 't-tomas', email: 'tomas@example.com', displayName: 'Tomás Silva' }; localStorage.mockauth = JSON.stringify(all); sessionStorage.setItem('mockuid', 't-tomas'); }); await p.goto(`${BASE}/my-files?show=shared&folder=F`); await p.locator('.fd-people').waitFor();
  await tile('Made before').getByText('You made it', { exact: false }).waitFor(); await tile('Quiz night').getByText('Made by', { exact: false }).waitFor();
  await p.getByRole('button', { name: '+ New' }).click(); await row('Upload files…').waitFor(); await row('Collab document').click(); await p.waitForURL(/\/doc\//);
  let id = ''; await until(p, 'the new document is its maker’s', async () => { const all = await stored(p); id = (Object.keys(all).find((k) => /^sharedDocs\/[^/]+$/.test(k) && all[k].createdBy === 't-tomas' && k !== 'sharedDocs/old') ?? '').split('/')[1] ?? ''; const d = all['sharedDocs/' + id]; return d?.owner === 't-tomas' && d.folder === 'F' && d.members.teacher1?.role === 'edit' || d; });
  await p.goto(`${BASE}/my-files?show=shared&folder=F`); await tile('Untitled').click({ button: 'right' }); for (const x of ['Rename', 'Move out of the folder', 'Delete']) await row(x).waitFor(); await pic(p, 'colleague-document'); await row('Rename').click(); await box.getByRole('textbox').fill('Trip letter'); await box.getByRole('button', { name: 'Rename' }).click(); await tile('Trip letter').waitFor();
  // Its folder's owner sees who made it, and taking it out gives it back.
  await p.evaluate(() => sessionStorage.setItem('mockuid', 'teacher1')); await p.goto(`${BASE}/my-files?show=shared&folder=F`); await tile('Trip letter').getByText('Made by', { exact: false }).waitFor(); await tile('Made before').getByText('Made by Tomás Silva', { exact: false }).waitFor();
  await tile('Trip letter').click({ button: 'right' }); await row('Take out of the folder…').click(); await box.getByText('Only', { exact: false }).first().waitFor(); await pic(p, 'take-out'); await box.getByRole('button', { name: 'Take it out' }).click();
  await until(p, 'it is back with its maker', async () => { const d = await at(id); return d.owner === 't-tomas' && !d.folder && !d.memberIds.length || d; }); await tile('Trip letter').waitFor({ state: 'detached' });
  await tile('Made before').click({ button: 'right' }); await row('Move out of the folder').click(); await until(p, 'its maker keeps one from before', async () => { const d = await at('old'); return !d.folder && d.members['t-tomas']?.role === 'edit' || d; }); assert.equal(await p.getByText('1 selected').count(), 0);
}

export const myFilesAgainJourneys = {
  'My Files again: files go into a shared folder, and a colleague’s document there stays theirs': sharedFolder,
  'My Files again: Search finds a sentence in a lesson, in a class and in a file, and opens at its task': lessonWords,
  'My Files again: the words in an uploaded PDF are found': pdfWords,
};
