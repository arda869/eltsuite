// What a teacher met in Search, My Files and shared folders: the words in a lesson, files already there going into a shared
// folder, and who a document belongs to. Journeys of test/smoke.mjs. SMOKE_SHOT=<folder/> keeps pictures.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { world } from './next-lesson-journeys.mjs';
import { asLearner, practice } from './handed-in-again.mjs';
import { seedPeople } from './people-seed.mjs';
import { learner } from './rooms-journeys.mjs';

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

/** Long names, the details, a folder's name that is taken, the apps grid, programs, and Back after a sound is added. */
async function small(s, BASE) {
  const { p } = s, LONG = 'Printouts, cards and everything else I use with the Tuesday evening adults at Harbour School, with the keys';
  await files(s, `const LONG = ${JSON.stringify(LONG)}; file('w', 'pdf', 'worksheet', { memberIds: ['teacher2'], members: { teacher2: { role: 'view', name: 'Tomás Rivera' } } }); file('a', 'lesson', 'When can we meet?', { path: LONG, standaloneLesson: true, mode: 'f2f' }); file('b', 'doc', 'Plan', { path: LONG }); fs['users/teacher1/folders/x'] = { path: LONG };`);
  await p.setViewportSize({ width: 1366, height: 768 }); await p.goto(`${BASE}/my-files?show=files`);
  const row = (t) => p.locator('.ma-files [data-sel]').filter({ hasText: t }).first(), tall = (l) => l.evaluate((e) => Math.round(e.getBoundingClientRect().height));
  await row('worksheet').waitFor();
  assert.equal(await row('worksheet').getByLabel('Shared').count(), 1, 'a file somebody else has has no sign of it');
  await p.getByRole('group', { name: 'Show files as' }).getByRole('button').first().click();
  await p.getByRole('button', { name: 'Details' }).click(); await p.waitForTimeout(400); await pic(p, 'details-tools'); const listAt = () => p.evaluate(() => Math.round(document.querySelector('.ma-files').getBoundingClientRect().top)), top = await listAt(); await row('worksheet').click(); await p.waitForTimeout(300); await pic(p, 'details-open');
  const gap = await p.evaluate(() => document.querySelector('.ma-files').getBoundingClientRect().top - document.querySelector('.ma-selbar').getBoundingClientRect().bottom);
  assert.equal(await listAt(), top, 'the list moves when a file is chosen'); assert.ok(gap < 32, `${gap}px of nothing under the bar`);
  assert.ok(await p.locator('.ma-selbar .btn').evaluateAll((l) => l.every((b) => b.scrollWidth <= b.clientWidth + 1 && getComputedStyle(b).fontSize !== '0px')), 'the bar’s buttons have no words');
  await p.getByRole('button', { name: 'Details' }).click();
  await row('Printouts').getByRole('button', { name: /What’s in/ }).click(); await row('Plan').waitFor(); await pic(p, 'long-folder');
  assert.ok(await tall(row('Plan')) <= 44 && await tall(row('When can we meet?')) <= 44, 'a long folder name makes the rows tall');
  // A name that is taken: the words have room, and the box stays where it was.
  await p.getByRole('button', { name: 'New folder' }).first().click();
  const box = p.getByRole('dialog').getByRole('textbox'); await box.waitFor(); await p.waitForTimeout(500); const before = Math.round((await box.boundingBox()).y);
  await box.fill(LONG); await p.keyboard.press('Enter'); await p.getByRole('alert').filter({ hasText: 'already here' }).waitFor(); await pic(p, 'folder-taken');
  await p.waitForTimeout(300); assert.ok(Math.abs((await box.boundingBox()).y - before) <= 1, 'the box moves for the error');
  assert.ok(await p.locator('.ask .wn-body').evaluate((e) => e.scrollHeight <= e.clientHeight + 1), 'the error has no room');
  await box.fill('Spring'); await p.keyboard.press('Enter');
  await p.waitForFunction(() => document.activeElement?.getAttribute('data-sel') === 'f:Spring'); await pic(p, 'folder-made');
  // The apps grid from the keyboard.
  const grid = p.getByRole('button', { name: 'All apps' }), on = () => p.evaluate(() => document.activeElement.textContent.trim());
  await grid.focus(); await p.keyboard.press('Enter'); await p.getByRole('menuitem').first().waitFor();
  const names = await p.locator('.apps-grid-menu .menu-app').allInnerTexts(); await p.waitForTimeout(50);
  assert.equal(await on(), names[0].trim()); await p.keyboard.press('ArrowRight'); assert.equal(await on(), names[1].trim()); await p.keyboard.press('ArrowDown'); assert.equal(await on(), names[4].trim()); await pic(p, 'apps-grid'); const ring = await p.evaluate(() => { const e = document.activeElement, c = getComputedStyle(e); return `${c.outlineStyle} ${c.outlineWidth}`; }); assert.match(ring, /^solid 2px/, 'no clear ring: ' + ring);
  await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('End'); assert.equal(await on(), names.at(-1).trim()); await p.keyboard.press('Home'); assert.equal(await on(), names[0].trim());
  await p.keyboard.press('Escape'); assert.equal(await p.locator('.apps-grid-menu:not([data-leaving])').count(), 0); assert.equal(await grid.evaluate((e) => e === document.activeElement), true);
  // A program isn't kept, and a file with no ending is.
  const add = async (...list) => { const [c] = await Promise.all([p.waitForEvent('filechooser'), (async () => { await p.getByRole('button', { name: '+ New' }).first().click(); await p.getByRole('menuitem', { name: /Upload files/ }).click(); })()]); await c.setFiles(list); };
  await add({ name: 'setup.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('MZ\x90\x00\x03') }, { name: 'attendance', mimeType: '', buffer: Buffer.from('Mia, Leo') });
  await p.getByText(/it’s a program or a script/i).first().waitFor(); await row('attendance').waitFor(); await pic(p, 'program-refused');
  assert.equal(await row('setup').count(), 0); assert.match(await row('attendance').innerText(), /File/);
  assert.ok(!/setup\.exe/.test(JSON.stringify(await stored(p))), 'the program was kept');
}
/** One sound opens by itself: Back is My Files again. */
async function soundBack(s, BASE) {
  const { p } = s, rate = 8000, n = rate * 2, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(6000 * Math.sin(i / 6)), 44 + i * 2);
  await files(s, `file('w', 'pdf', 'worksheet');`);
  await p.goto(`${BASE}/classes`); await p.goto(`${BASE}/my-files?show=files`); await p.locator('.ma-files [data-sel]').first().waitFor();
  const [c] = await Promise.all([p.waitForEvent('filechooser'), (async () => { await p.getByRole('button', { name: '+ New' }).first().click(); await p.getByRole('menuitem', { name: /Upload files/ }).click(); })()]);
  await c.setFiles({ name: 'dialogue.wav', mimeType: 'audio/wav', buffer: b });
  const editor = p.getByRole('dialog', { name: 'Recording editor' }); await editor.waitFor(); await p.waitForTimeout(2500);
  await p.goBack(); await p.waitForTimeout(800); if (await p.getByRole('button', { name: /Leave|Don’t save/ }).count()) await p.getByRole('button', { name: /Leave|Don’t save/ }).first().click();
  await editor.waitFor({ state: 'detached' }); assert.match(p.url(), /my-files\?show=files/); await p.locator('.ma-files [data-sel]').first().waitFor(); await pic(p, 'back-after-sound');
  await p.goBack(); await p.waitForURL(/classes/);
}

/** A double click on Copy is one press: the lesson behind the window stays shut. */
async function copyTwice(s, BASE) {
  const { p } = s, d = await files(s, `fs['classes/two'] = { ...fs[C], name: 'A2 Morning', code: 'TWOTWO' }; for (let i = 0; i < 9; i++) fs[C + '/items/more' + i] = { ...fs[C + '/items/job'], title: 'Lesson ' + i, order: 20 + i };`);
  await p.setViewportSize({ width: 1366, height: 768 }); await p.goto(`${BASE}/class/${d.C.split('/')[1]}`);
  await p.getByRole('button', { name: /^(More|Options).*A job interview/ }).first().click(); await p.getByRole('menuitem', { name: /Copy to another class/ }).click();
  const w = p.getByRole('dialog', { name: /Copy/ }), copy = w.getByRole('button', { name: 'Copy', exact: true }); await copy.waitFor(); await pic(p, 'copy-window'); await w.getByText('A2 Morning').first().click(); await until(p, 'Copy can be pressed', () => copy.isEnabled()); const at = p.url(), b = await copy.boundingBox();
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2]; await p.mouse.move(x, y);
  await p.evaluate(() => { window.__hits = 0; document.addEventListener('click', (e) => { if (!e.target.closest('.wn-back')) window.__hits++; }); });
  await p.mouse.dblclick(x, y); await w.waitFor({ state: 'detached' }); await p.waitForTimeout(900);
  assert.equal(p.url(), at, 'the lesson behind the window opened'); assert.equal(await p.evaluate(() => window.__hits), 0, 'the second press landed behind the window');
}

/** Programs: one by its name, and one that has been given another name. Each is refused with the reason, nothing of it is kept, and an ordinary file beside it goes. */
const MZ = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(80)]), SETUP = { name: 'setup.exe', mimeType: 'application/octet-stream', buffer: MZ }, DRESSED = { name: 'worksheet.pdf', mimeType: 'application/pdf', buffer: MZ }, PLAIN = { name: 'homework.txt', mimeType: 'text/plain', buffer: Buffer.from('My homework.') };
const DOCX = { name: 'homework.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('PK words') };
/** What is kept, apart from who is here and when. */
const keys = async (p, part) => Object.keys(await stored(p)).filter((k) => part.test(k)).sort().join('\n');
const noneKept = async (p) => { const all = JSON.stringify(await stored(p)); assert.ok(!/setup\.exe|worksheet\.pdf/.test(all), 'a program was kept'); assert.ok(!all.includes(MZ.toString('base64').slice(0, 40)), 'the bytes of a program were kept'); };
async function programsInMessages(s, BASE, axe) {
  const { p } = s, d = await seedPeople(p, BASE), chat = async (who) => { const at = `${BASE}/${who === p ? 'people' : 'messages'}?c=${d.miaChat}`; await who.bringToFront(); await who.goto(at); await who.locator('.chat-plus').first().waitFor(); };
  // A teacher's goes by way of My Files.
  await chat(p); const was = await keys(p, /^(chats|sharedDocs|media)|\/msgs\//);
  await p.locator('input[type=file][multiple]').first().setInputFiles([SETUP, DRESSED]); const w = p.getByRole('dialog', { name: 'Share a file' });
  await w.getByText(/“setup\.exe”: it’s a program or a script/).waitFor(); await w.getByText(/“worksheet\.pdf”: it’s a program or a script/).waitFor(); await axe(p, 'A program is refused in a chat'); await pic(p, 'program-chat-teacher');
  assert.equal(await keys(p, /^(chats|sharedDocs|media)|\/msgs\//), was); await noneKept(p); await p.keyboard.press('Escape'); await w.waitFor({ state: 'detached' });
  await p.locator('input[type=file][multiple]').first().setInputFiles(PLAIN); await w.getByRole('button', { name: /^Share (1|a|the)?.*file|^Share$/ }).last().click(); await w.waitFor({ state: 'detached' }); await p.locator('.msg-file, .msg').filter({ hasText: 'homework' }).first().waitFor();
  // A learner's goes straight into the chat.
  const l = await learner(s, BASE, 'Mia', false); await chat(l); const msgs = await keys(l, /^chats\/|\/msgs\//), pick = l.locator('input[type=file][accept*=".pdf"]').first();
  await pick.setInputFiles(SETUP); await l.getByText('You can only send documents and sound files here', { exact: false }).waitFor();
  await pick.setInputFiles(DRESSED); await l.getByText('This file is a program. A program can harm someone’s computer, so you can’t send it.').waitFor(); await pic(l, 'program-chat-learner');
  assert.equal(await keys(l, /^chats\/|\/msgs\//), msgs); await noneKept(l);
  await pick.setInputFiles(DOCX); await l.locator('.chat-file').filter({ hasText: 'homework.docx' }).waitFor(); assert.equal(await l.getByText('This file is a program', { exact: false }).count(), 0, 'the old reason stays');
}
async function programsHandedIn(s, BASE, axe) {
  const { p, ctx, demo: d } = s; await practice(p, d, 'home', [{ title: 'A poster', content: [{ type: 'upload', attrs: { id: 'u', kinds: ['any'], maxMB: 5, maxFiles: 2, note: '' } }] }]);
  const l = await asLearner(ctx, BASE); await l.goto(`${BASE}/learn/home?task=home-0`); const pick = l.locator('.task-upload input[type=file]').first(); await pick.waitFor({ state: 'attached' });
  for (const f of [SETUP, DRESSED]) { await pick.setInputFiles(f); await l.getByText(`${f.name} is a program. A program can harm someone’s computer, so you can’t send it.`, { exact: false }).waitFor(); }
  assert.equal(await l.locator('.up-name').count(), 0); await axe(l, 'A program is refused in a hand-in'); await pic(l, 'program-hand-in'); await noneKept(l);
  await pick.setInputFiles(PLAIN); await l.locator('.up-name').getByText('homework.txt').waitFor();
}
async function programsInNotebook(s, BASE, axe) {
  const { p, demo: d } = s; await p.goto(`${BASE}/class/${d.classId}?tab=notebook`); await p.locator('.cnb-sheet').waitFor({ timeout: 60000 }); const pick = p.locator('.cnb-bar input[type=file], .cnb > input[type=file]');
  for (const f of [SETUP, DRESSED]) { await pick.setInputFiles(f); const box = p.getByRole('alertdialog').filter({ hasText: f.name }); await box.getByText('it’s a program or a script', { exact: false }).waitFor(); if (f === SETUP) { await axe(p, 'A program is refused in a notebook'); await pic(p, 'program-notebook'); } await box.getByRole('button', { name: 'Got it' }).click(); await box.waitFor({ state: 'detached' }); }
  assert.equal(await p.locator('.cnb-file').count(), 0); await noneKept(p);
  await pick.setInputFiles(DOCX); await p.locator('.cnb-file', { hasText: 'homework.docx' }).waitFor();
}

export const myFilesAgainJourneys = {
  'A program is refused in Messages, whoever sends it and whatever it is called, and says why': programsInMessages,
  'A program is refused in a learner’s hand-in, and says why': programsHandedIn,
  'A program is refused in a class notebook, and says why': programsInNotebook,
  'small things in My Files: long names, details, a taken name, the apps grid and programs': small,
  'a double click on Copy copies once and opens nothing': copyTwice,
  'Back after a sound is added is My Files': soundBack,
  'My Files again: files go into a shared folder, and a colleague’s document there stays theirs': sharedFolder,
  'My Files again: Search finds a sentence in a lesson, in a class and in a file, and opens at its task': lessonWords,
  'My Files again: the words in an uploaded PDF are found': pdfWords,
};
