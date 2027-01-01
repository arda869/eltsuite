// Materials, notes and quick questions beside the lessons in a class. Joined into test/smoke.mjs.
import assert from 'node:assert/strict';
import { asMia } from './alone-in-class.mjs';
import { readFile } from 'node:fs/promises';
import { seedPdf } from './pdf-edit-journey.mjs';

const fsOf = (p) => p.evaluate(() => JSON.parse(localStorage.mockfs));
const itemsOf = async (p, c) => Object.entries(await fsOf(p)).filter(([k]) => new RegExp(`^classes/${c}/items/[^/]+$`).test(k)).map(([k, v]) => ({ id: k.split('/').pop(), ...v }));
const until = async (p, what, look, ms = 15000) => { for (let i = 0; i < ms / 100; i++) { const x = await look(); if (x) return x; await p.waitForTimeout(100); } throw Error(`Never: ${what}`); };
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const pic = async (p, name) => { if (process.env.ALONE_SHOTS) { await p.waitForTimeout(600); await p.screenshot({ path: `${process.env.ALONE_SHOTS}/${name}.png` }); } };
/** The window that asks for a picture on a first visit comes when it is ready: it is put off whenever it does. */
const calm = (l) => l.addLocatorHandler(l.getByRole('button', { name: 'Later', exact: true }), (b) => b.click());

/** A tone of half a second, as a file. */
const wav = () => { const n = 8000, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(9000 * Math.sin(i / 6)), 44 + i * 2); return b; };
/** In My Files: a document with words, two files and a picture in a folder, a file beside it. */
const seed = (p) => p.evaluate(async () => {
  const [{ newSharedDoc }, { saveUpload }] = await Promise.all(['/src/lib/sharedDocs.ts', '/src/lib/uploadToFiles.ts'].map((x) => import(x))), me = { uid: 'teacher1', name: 'Arda' };
 
  const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 200; const g = canvas.getContext('2d'); g.fillStyle = '#2f7d6b'; g.fillRect(0, 0, 320, 200); g.fillStyle = '#fff'; g.font = '40px sans-serif'; g.fillText('Station', 90, 115);
  const png = await new Promise((ok) => canvas.toBlob(ok, 'image/png')), set = { me, picture: 'standard', sound: 96 };
  const file = (name, words) => new File([words], name, { type: 'text/plain' });
  const doc = await newSharedDoc(me, 'doc', 'How to write an email', '');
  await saveUpload(file('Word list.txt', 'station, ticket, platform'), 'other', { ...set, folder: 'Unit 4' }); await saveUpload(file('Homework ideas.txt', 'one, two'), 'other', { ...set, folder: 'Unit 4/Extra' });
  await saveUpload(new File([png], 'Station.png', { type: 'image/png' }), 'picture', { ...set, folder: 'Unit 4' }); await saveUpload(file('My own notes.txt', 'private'), 'other', { ...set, folder: '' });
  return { doc };
});

/** Its words, typed by the teacher. */
const write = async (p, BASE, id) => { await p.goto(`${BASE}/doc/${id}`); const page = p.locator('.dp-main .ProseMirror').first(); await page.waitFor({ timeout: 60000 }); await page.click(); await p.keyboard.type('Start with a greeting. Say why you are writing. Finish with your name.'); await p.waitForTimeout(2500); };

/** The document over the whole page: its words to read, or to write in. */
const paper = (l, words = 'Start with a greeting') => l.locator('.cd-overlay :is(.cd-view, .editor-host:not([hidden]) .ProseMirror)', { hasText: words }).waitFor({ timeout: 60000 });

async function materials({ p, ctx, demo, errors }, BASE, axe) {
  const c = demo.classId, home = `${BASE}/class/${c}`, ids = await seed(p), row = (id) => p.locator(`#item-${id}`);
  const open = async () => { await p.getByRole('button', { name: 'Add', exact: true }).click(); await p.getByRole('menuitem', { name: 'Collab document', exact: true }).waitFor(); };
  await write(p, BASE, ids.doc);
  const add = async (what) => { await open(); await p.getByRole('menuitem', { name: what, exact: true }).click(); }, was = new Set((await itemsOf(p, c)).map((x) => x.id));
  const made = async (tool) => { const x = await until(p, `${tool} in the class`, async () => (await itemsOf(p, c)).find((i) => i.tool === tool && !was.has(i.id))); was.add(x.id); return x; };

  // One menu, in groups, that fits a small laptop.
  await p.setViewportSize({ width: 1280, height: 640 }); await p.goto(home); await open();
  assert.deepEqual(await p.getByRole('menu').locator('.ctx-group').allInnerTexts(), ['Lessons', 'Activities', 'Materials']);
  assert.deepEqual((await p.getByRole('menuitem').allInnerTexts()).map((t) => t.split('\n')[0].trim()).slice(4), ['Flashcards', 'Minigame', 'AI Language Feedback', 'Quick question', 'Survey', 'Collab document', 'PDF', 'Web link', 'Recording or video', 'File', 'Folder', 'Topic', 'Note', 'From the Resource Hub']);
  const menu = await p.getByRole('menu').evaluate((m) => ({ all: m.scrollHeight <= m.clientHeight + 1 && m.scrollWidth <= m.clientWidth + 1, in: m.getBoundingClientRect().bottom <= innerHeight })); assert.deepEqual(menu, { all: true, in: true }, 'nothing of the menu is hidden');
  await axe(p, 'Add in a class'); await pic(p, 'menu'); await p.keyboard.press('Escape'); await p.setViewportSize({ width: 1300, height: 900 });

  // A document, only to read: learners get exactly that, and no date is asked for.
  await add('Collab document'); let w = p.getByRole('dialog', { name: 'Collab document' }); await w.getByRole('radio', { name: /How to write an email/ }).click(); assert.equal(await w.getByLabel(/^Due/).count(), 0);
  await w.getByText('Learners open the document and read it.', { exact: false }).waitFor(); await axe(p, 'Add a document to a class'); await pic(p, 'document');
  await w.getByRole('button', { name: /^Add/ }).last().click(); await w.waitFor({ state: 'detached' }); const read = await made('doc'); assert.equal(read.type, 'material'); assert.ok(!read.due);
  const roles = async () => (await fsOf(p))[`sharedDocs/${ids.doc}`].classes?.[c]?.role ?? null; assert.equal(await roles(), 'view');
  // A copy for each learner to write in: handed in, with a date, and the file itself is given to nobody more.
  await add('Collab document'); await w.getByRole('radio', { name: /How to write an email/ }).click(); await w.getByLabel('What learners do').click(); await p.getByRole('option', { name: 'Write in it' }).click(); await w.getByLabel('Who writes together').click(); await p.getByRole('option', { name: /^Each learner/ }).click();
  await w.getByLabel(/^Due.*day$/).fill('2031-05-06'); await pic(p, 'document-write'); await w.getByRole('button', { name: /^Add/ }).last().click(); await w.waitFor({ state: 'detached' });
  const hand = await made('doc'); assert.equal(hand.type, 'practice'); assert.ok(hand.due); assert.equal(await roles(), 'view'); assert.notEqual(hand.docKey, read.docKey);

  // A link: https only, and it says where it goes.
  await add('Web link'); w = p.getByRole('dialog', { name: 'Web link' }); await w.getByLabel('Link', { exact: true }).fill('javascript:alert(1)'); await w.getByRole('button', { name: 'Add link' }).click(); await w.getByText(/This link doesn’t work/).waitFor();
  await w.getByLabel('Link', { exact: true }).fill('https://www.example.com/story?x=1'); await w.getByLabel('Name').fill('Listen to a story'); await w.getByLabel(/A line about the link/).fill('The first part only.'); await axe(p, 'Add a link to a class'); await pic(p, 'link'); await w.getByRole('button', { name: 'Add link' }).click(); await w.waitFor({ state: 'detached' });
  const link = await made('link'), a = row(link.id).locator('a.title'); assert.equal(await a.getAttribute('href'), 'https://www.example.com/story?x=1'); assert.equal(await a.getAttribute('target'), '_blank'); assert.match(await a.getAttribute('rel'), /noreferrer/); await row(link.id).getByText(/example\.com, leaves ELT Suite/).waitFor();
  const more = async (id, what) => { await row(id).hover(); await row(id).locator('[aria-haspopup="menu"]').last().click(); await p.getByRole('menuitem', { name: 'Delete', exact: true }).waitFor(); const all = (await p.getByRole('menuitem').allInnerTexts()).map((t) => t.split('\n')[0].trim()); if (what) await p.getByRole('menuitem', { name: what, exact: true }).click(); else await p.keyboard.press('Escape'); return all; };
  const rows = await more(link.id, 'Change the link…'); for (const no of ['Set a due date', 'Results', 'Print…', 'Change type…', 'Share…']) assert.ok(!rows.includes(no), `${no} isn’t for a link`);
  w = p.getByRole('dialog', { name: 'Change the link' }); await w.getByLabel('Name').fill('A story to listen to'); await w.getByRole('button', { name: 'Save' }).click(); await w.waitFor({ state: 'detached' }); await row(link.id).getByText('A story to listen to').waitFor();

  // A file, and a folder that follows My Files.
  await add('File'); w = p.getByRole('dialog', { name: 'File', exact: true }); await w.getByRole('radio', { name: /My own notes/ }).click(); await axe(p, 'Add a file to a class'); await pic(p, 'file'); await w.getByRole('button', { name: /^Add/ }).last().click(); await w.waitFor({ state: 'detached' }); const file = await made('file');
  await add('Folder'); w = p.getByRole('dialog', { name: 'Folder' }); await w.getByRole('radio', { name: /Unit 4/ }).first().click(); await w.getByText(/Files you add to this folder later appear here too/).waitFor(); await axe(p, 'Add a folder to a class'); await pic(p, 'folder'); await w.getByRole('button', { name: /^Add/ }).last().click(); await w.waitFor({ state: 'detached' }); const folder = await made('folder');

  // A note is written in place.
  await add('Note'); const box = p.getByRole('textbox', { name: 'Note' }); await box.waitFor(); await box.pressSequentially('Read this before Monday. '); await p.getByRole('button', { name: 'Bold', exact: true }).click(); await box.pressSequentially('Bring your notebook.'); await axe(p, 'Writing a note in a class'); await pic(p, 'note'); await p.locator('.bs-notebar').getByRole('button', { name: 'Save' }).click();
  const note = await made('note'); await row(note.id).locator('strong', { hasText: 'Bring your notebook.' }).waitFor(); assert.equal(await row(note.id).locator('a.title').count(), 0, 'a note isn’t opened'); assert.deepEqual((await more(note.id)).filter((t) => /due|Lock|Results|Share|link/i.test(t)), []);

  // A quick question.
  await add('Quick question'); w = p.getByRole('dialog', { name: 'Quick question' }); await w.getByLabel('Question').fill('Which topic shall we do next?'); await w.getByLabel('Choice 1', { exact: true }).fill('Food'); await w.getByRole('button', { name: 'Add question' }).click(); await w.getByText('Write two choices or more.').waitFor(); await w.getByLabel('Choice 2', { exact: true }).fill('Travel'); await w.getByRole('button', { name: 'Add a choice' }).click(); await w.getByLabel('Choice 3', { exact: true }).fill('Music');
  await axe(p, 'Add a quick question to a class'); await pic(p, 'question'); await w.getByRole('button', { name: 'Add question' }).click(); await w.waitFor({ state: 'detached' }); const ask = await made('ask'); await row(ask.id).getByText('0 of 6 answered').waitFor();
  await axe(p, 'A class with materials'); await pic(p, 'class');

  // The learner: each opens as what it is, and nothing of it is work to do.
  const l = await asMia(ctx, BASE), at = (id) => l.goto(`${BASE}/learn/${id}`); await calm(l);
  const show = async () => { await l.goto(`${BASE}/?show=lessons`); await l.getByRole('button', { name: /^Lessons/ }).first().click(); await l.getByText('Read this before Monday.', { exact: false }).waitFor({ timeout: 30000 }); }; await show();
  const line = l.locator('.item', { hasText: 'A story to listen to' }); assert.match(await line.locator('a').getAttribute('rel'), /noreferrer/); await line.getByText(/Opens example\.com\. It leaves ELT Suite\./).waitFor(); assert.equal(await l.locator('.todo-item', { hasText: /story|notes|Unit 4|topic/ }).count(), 0);
  const q = l.locator('.item.is-ask'); await q.getByRole('button', { name: 'Travel' }).click(); await q.getByText('Your answer is saved. You can change it.').waitFor(); await q.getByText('Your class').waitFor({ timeout: 20000 }); await axe(l, 'A class with materials, as a learner'); await pic(l, 'learner-class');
  await q.getByRole('button', { name: 'Music' }).click(); await until(l, 'the changed answer', async () => Object.entries(await fsOf(l)).some(([k, v]) => k.startsWith(`classes/${c}/surveyResponses/`) && v.answers.q === 2));
  await at(read.id); await paper(l); assert.equal(await l.locator('.cd-overlay .ProseMirror').getAttribute('contenteditable'), 'false'); assert.ok(await l.locator('.cd-overlay .cd-view').isVisible(), 'a document to read is shown to read'); await axe(l, 'A document to read, as a learner'); await pic(l, 'learner-document'); await l.getByRole('button', { name: 'Back to your class' }).click(); await l.waitForURL((u) => !u.pathname.startsWith('/learn/'));
  await at(folder.id); await l.getByRole('button', { name: 'Open Station' }).waitFor({ timeout: 30000 }); assert.deepEqual(await l.locator('.bs-thing strong').allInnerTexts(), ['Station', 'Word list.txt', 'Homework ideas.txt']); await axe(l, 'A folder, as a learner'); await pic(l, 'learner-folder');
  const [down] = await Promise.all([l.waitForEvent('download'), l.getByRole('button', { name: 'Download all' }).click()]); assert.match(down.suggestedFilename(), /^Unit 4.*\.zip$/); await l.getByRole('button', { name: 'Open Station' }).click(); await l.locator('.pv img, .fpv img, [role=dialog] img').first().waitFor({ timeout: 20000 }); await l.keyboard.press('Escape');
  await at(file.id); const [one] = await Promise.all([l.waitForEvent('download'), l.getByRole('button', { name: /^Download My own notes/ }).click()]); assert.equal(one.suggestedFilename(), 'My own notes.txt');

  // The one to write in is handed in, and waits for the teacher like anything handed in.
  await at(hand.id); await paper(l); await l.locator('.cd-overlay .ProseMirror').click(); await l.keyboard.type('Dear Sir or Madam,'); await pic(l, 'learner-writes'); await l.getByRole('button', { name: 'Back to the task' }).click(); await l.getByText(/Your work is saved as you write/).waitFor(); await axe(l, 'A document to hand in, as a learner'); await pic(l, 'learner-hand-in'); await l.getByRole('button', { name: 'Hand in', exact: true }).first().click(); const sure = l.getByRole('dialog').getByRole('button', { name: /^Hand in/ }); await sure.click({ timeout: 4000 }).catch(() => {});
  await until(l, 'handed in', async () => Object.entries(await fsOf(l)).some(([k, v]) => k.startsWith(`classes/${c}/answers/`) && v.itemId === hand.id && v.checked)); await show(); await l.close();

  await p.goto(home); await row(hand.id).getByText(/to mark|to check/).waitFor({ timeout: 20000 }).catch(async () => { throw Error('The row says: ' + await row(hand.id).innerText()); }); await row(ask.id).getByText('1 of 6 answered').waitFor(); await pic(p, 'class-later');
  // The question: the numbers, the names on pressing one, and closed.
  await row(ask.id).locator('.title').click(); await p.getByRole('button', { name: /^Music/ }).click(); await p.locator('.bs-names').getByText(/Mia/).waitFor(); await axe(p, 'A quick question, as its teacher'); await pic(p, 'question-answers'); await p.goto(home); await more(ask.id, 'Close the question'); await row(ask.id).getByText(/^Closed\./).waitFor();
  // Reports never count them, and a copy is the same thing with answers of its own.
  await p.goto(`${home}?tab=reports`); await p.locator('.rp, .reports, main').first().waitFor(); await p.waitForTimeout(1500); assert.equal(await p.getByRole('button', { name: /Which topic shall we do next|A story to listen to/ }).count(), 0);
  const copies = await p.evaluate(async ({ c, list }) => { const { copyLesson } = await import('/src/lib/copy.ts'), out = []; for (const id of list) { const made = await copyLesson(c, id, c, { title: 'Copy' }), x = JSON.parse(localStorage.mockfs)[`classes/${c}/items/${made}`]; out.push([x.type, x.tool, x.docKey ?? '', x.ask?.id ?? '', x.ask?.closed ?? '']); } return out; }, { c, list: [read.id, link.id, folder.id, note.id, ask.id] });
  assert.deepEqual(copies.map((x) => x.slice(0, 2)), [['material', 'doc'], ['material', 'link'], ['material', 'folder'], ['material', 'note'], ['material', 'ask']]); assert.equal(copies[0][2], read.docKey); assert.notEqual(copies[4][3], ask.ask.id); assert.equal(copies[4][4], false);

  // Taken out of the class, the document is closed to its learners again: once nothing else there has it.
  await p.goto(home); for (const x of (await itemsOf(p, c)).filter((i) => i.docKey === read.docKey)) { assert.equal(await roles(), 'view'); await more(x.id, 'Delete'); await p.getByRole('alertdialog').or(p.getByRole('dialog')).getByRole('button', { name: /^Delete/ }).click(); await row(x.id).waitFor({ state: 'detached' }); }
  await until(p, 'the document taken back', async () => (await roles()) === null);
  assert.equal(errors.length, 0, errors.join('; '));
}

async function pdfAndSound({ p, ctx, demo, errors }, BASE, axe) {
  const c = demo.classId, home = `${BASE}/class/${c}`, was = new Set((await itemsOf(p, c)).map((x) => x.id));
  const made = async (tool) => { const x = await until(p, `${tool} in the class`, async () => (await itemsOf(p, c)).find((i) => (i.tool === tool || (tool === 'pdf' && i.givenPdf)) && !was.has(i.id)), 60000); was.add(x.id); return x; };
  const add = async (what) => { await p.getByRole('button', { name: 'Add', exact: true }).click(); await p.getByRole('menuitem', { name: what, exact: true }).click(); };
  await seedPdf(p, 'worksheet', 'At the station');
  // The PDF opens with its own Add to a class: everyone reads it, or each writes on a copy.
  for (const way of ['read', 'copy']) {
    await p.goto(home); await add('PDF'); let w = p.getByRole('dialog', { name: 'PDF', exact: true }); await w.getByRole('radio', { name: /At the station/ }).click(); if (way === 'read') { await axe(p, 'Add a PDF to a class'); await pic(p, 'pdf'); } await w.getByRole('button', { name: 'Next', exact: true }).click(); await p.waitForURL(/\/doc\//);
    w = p.getByRole('dialog', { name: 'Add to a class' }); await w.getByRole('radio', { name: /Everyone reads it/ }).waitFor({ timeout: 60000 }); if (way === 'copy') await w.getByRole('radio', { name: /Each learner writes/ }).click(); assert.equal(await w.getByLabel(/^Due.*day$/).count(), way === 'copy' ? 1 : 0); if (way === 'read') { await axe(p, 'A PDF for a class'); await pic(p, 'pdf-way'); } await w.getByRole('button', { name: 'Add to Demo class', exact: true }).click(); await p.getByText('Added to Demo class.').waitFor({ timeout: 90000 });
    const x = await made('pdf'); assert.equal(x.type, way === 'read' ? 'material' : 'practice'); assert.equal(!!x.givenPdf, way === 'copy');
    if (way === 'read') { const l = await asMia(ctx, BASE); await l.goto(`${BASE}/learn/${x.id}`); await l.locator('.pdf-pagewrap, .pdf-stack').first().waitFor({ timeout: 60000 }); assert.equal(await l.locator('.frame-foot').count(), 0, 'nothing to hand in'); await axe(l, 'A PDF to read, as a learner'); await l.waitForFunction(() => { const c = document.querySelector('canvas.pdf-page'); return c && c.width > 300; }, null, { timeout: 30000 }).catch(() => {}); await l.waitForTimeout(1500); await pic(l, 'learner-pdf'); await l.close(); }
  }
  // One uploaded just now opens to be made ready: its page says that it isn't in the class yet. With boxes, each learner starts with a copy, in this class.
  await p.goto(home); await add('PDF'); let u = p.getByRole('dialog', { name: 'PDF', exact: true }); const [chooser] = await Promise.all([p.waitForEvent('filechooser'), u.getByRole('button', { name: 'Upload a PDF' }).click()]); await chooser.setFiles({ name: 'New form.pdf', mimeType: 'application/pdf', buffer: await readFile(new URL('./fixtures/pdf-edit/worksheet.pdf', import.meta.url)) }); await u.getByRole('radio', { name: /New form/ }).waitFor({ timeout: 60000 }); await u.getByRole('button', { name: 'Next', exact: true }).click({ timeout: 60000 }); await p.waitForURL(/\/doc\//);
  const notYet = p.getByText(/^This PDF isn’t in your class yet/); await notYet.waitFor({ timeout: 60000 }); await p.locator('.pdf-pagewrap').first().waitFor(); assert.equal(await p.getByRole('dialog', { name: 'Add to a class' }).count(), 0); await axe(p, 'A new PDF for a class'); await pic(p, 'I6-not-in-the-class-yet');
  await p.evaluate(() => { const ed = [...document.querySelectorAll('.ProseMirror')].find((x) => x.querySelector('.pdf-pagewrap')).editor; ed.commands.insertContentAt(ed.state.doc.firstChild.nodeSize - 1, [{ type: 'pdfBox', attrs: { page: 0, x: .2, y: .2, w: .3, h: .03, fs: 13 }, content: [{ type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'nf1', answers: ['yes'] } }] }] }]); });
  await p.locator('.pds-say').getByRole('button', { name: 'Add to a class' }).click(); u = p.getByRole('dialog', { name: 'Add to a class' }); await u.getByRole('button', { name: 'Add to Demo class', exact: true }).waitFor({ timeout: 60000 }); assert.equal(await u.getByRole('radio', { name: /Each learner writes/ }).getAttribute('aria-checked'), 'true'); await pic(p, 'I5-each-writes-on-a-copy');
  await u.getByRole('button', { name: 'Add to Demo class', exact: true }).click(); await p.getByText('Added to Demo class.').waitFor({ timeout: 90000 }); const form = await made('pdf'); assert.ok(form.givenPdf); await notYet.waitFor({ state: 'detached' });
  // A recording: uploaded in the window, kept in My Files, one player for learners.
  await p.goto(home); await add('Recording or video'); const w = p.getByRole('dialog', { name: 'Recording or video' }); await axe(p, 'Add a recording to a class'); await w.getByRole('button', { name: /Upload/ }).click();
  const up = p.getByRole('dialog', { name: 'Add a recording or video' }); await up.locator('input[type=file]').first().setInputFiles({ name: 'Announcement.wav', mimeType: 'audio/wav', buffer: wav() });
  const pick = w.getByRole('radio', { name: /Announcement/ }); await pick.waitFor({ timeout: 60000 }).catch(async (e) => { await pic(p, 'media-failed'); throw e; }); if (await pick.getAttribute('aria-checked') !== 'true') await pick.click(); await pic(p, 'recording'); await w.getByRole('button', { name: /^Add/ }).last().click(); await w.waitFor({ state: 'detached' });
  const media = await made('media'); assert.equal(media.type, 'material'); await p.locator(`#item-${media.id}`).getByText('Recording', { exact: true }).waitFor();
  const l = await asMia(ctx, BASE); await l.goto(`${BASE}/learn/${media.id}`); await l.locator('.task-frame').getByRole('button', { name: /^Play/ }).first().waitFor({ timeout: 60000 }); assert.equal(await l.locator('.frame-foot').count(), 0); await axe(l, 'A recording, as a learner'); await pic(l, 'learner-recording'); await l.close();
  await p.locator(`#item-${media.id} .title`).click(); await p.waitForURL(/\/lesson\//); await p.locator('.task-frame, .te, .ProseMirror').first().waitFor({ timeout: 60000 }); await axe(p, 'A recording in a class, as its teacher'); await pic(p, 'teacher-recording');
  // A YouTube link plays on the page: learners never leave.
  await p.goto(home); await add('Web link'); const y = p.getByRole('dialog', { name: 'Web link' }); await y.getByLabel('Link', { exact: true }).fill('https://youtu.be/dQw4w9WgXcQ'); await y.getByLabel('Name', { exact: true }).fill('A song'); await y.getByRole('button', { name: 'Add link', exact: true }).click(); await y.waitFor({ state: 'detached' });
  const song = (await itemsOf(p, c)).find((x) => x.title === 'A song'); assert.equal(song.type, 'material'); const m = await asMia(ctx, BASE); await m.goto(`${BASE}/learn/${song.id}`); await m.locator('.task-frame iframe[src*="youtube"], .task-frame [data-youtube], .task-frame .yt, .task-frame .mp').first().waitFor({ timeout: 60000 }); assert.equal(await m.locator('.frame-foot').count(), 0); await axe(m, 'A YouTube video, as a learner'); await pic(m, 'learner-youtube'); await m.close();
  assert.equal(errors.length, 0, errors.join('; '));
}

/** A phone: the sheet to add from, and each of them as a learner sees it. */
async function onAPhone({ p, ctx, demo, errors }, BASE, axe) {
  const c = demo.classId, ids = await seed(p); await write(p, BASE, ids.doc);
  const made = await p.evaluate(async ({ c, ids }) => {
    const [give, files, { doc, getDoc }] = await Promise.all(['/src/beside/give.ts', '/src/beside/files.ts', '/test/mock/firestore.ts'].map((x) => import(x))), at = { classId: c, className: 'Demo class', topicId: null }, d = { ...(await getDoc(doc({}, 'sharedDocs', ids.doc))).data(), id: ids.doc };
    return { doc: await give.giveDoc(d, { role: 'view', scope: 'class' }, at), link: await give.giveLink({ url: 'https://example.com/story', title: 'Listen to a story', about: 'The first part only.' }, at), note: await give.giveNote({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Read this before Monday.' }] }] }, at), ask: await give.giveAsk({ id: 'ask1', q: 'Which topic shall we do next?', options: ['Food', 'Travel'], show: 'after' }, at), folder: await files.giveFiles({ folder: 'Unit 4' }, 'Unit 4', at) };
  }, { c, ids });
  const { learner } = await import('./phone-learner.mjs'), { f } = await learner({ p, ctx, demo, errors }, BASE, {});
  await calm(f); await f.goto(`${BASE}/?show=lessons`); await f.getByText('Read this before Monday.').waitFor({ timeout: 60000 }); assert.ok(await wide(f) <= 1); await axe(f, 'Materials on a phone'); await pic(f, 'phone-class');
  await f.locator('.item.is-ask').getByRole('button', { name: 'Food' }).tap(); await f.getByText('Your answer is saved. You can change it.').waitFor(); await pic(f, 'phone-question');
  await f.goto(`${BASE}/learn/${made.folder}`); await f.getByRole('button', { name: 'Open Station' }).waitFor({ timeout: 30000 }); assert.ok(await wide(f) <= 1); await axe(f, 'A folder on a phone'); await pic(f, 'phone-folder');
  await f.goto(`${BASE}/learn/${made.doc}`); await paper(f); assert.ok(await wide(f) <= 1); await axe(f, 'A document to read on a phone'); await pic(f, 'phone-document'); await f.getByRole('button', { name: /your class/ }).tap(); await f.waitForURL((u) => !u.pathname.startsWith('/learn/'));

  // The teacher's phone: one sheet, everything in it reached, a target of 44 px or more.
  const t = await ctx.browser().newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, storageState: await ctx.storageState() }), h = await t.newPage(); await h.goto(`${BASE}/class/${c}`); await h.evaluate(() => sessionStorage.setItem('mockuid', 'teacher1')).catch(() => {}); await h.reload();
  await h.getByRole('button', { name: 'Add', exact: true }).tap({ timeout: 60000 }); const sheet = h.locator('.ctx-sheet'); await sheet.waitFor(); await h.waitForTimeout(500); await axe(h, 'Add in a class on a phone'); await pic(h, 'phone-menu');
  assert.deepEqual((await sheet.getByRole('menuitem').evaluateAll((l) => l.filter((x) => x.getBoundingClientRect().height < 43).map((x) => x.textContent))), []); await sheet.getByRole('menuitem', { name: 'Folder', exact: true }).scrollIntoViewIfNeeded(); await sheet.getByRole('menuitem', { name: 'Web link', exact: true }).tap(); const w = h.getByRole('dialog', { name: 'Web link' }); await w.waitFor(); await h.waitForTimeout(500); assert.ok(await wide(h) <= 1); await pic(h, 'phone-link'); await t.close();
  assert.equal(errors.length, 0, errors.join('; '));
}

export const besideClassJourneys = {
  'Materials, notes and a quick question stand beside the lessons in a class, and are never work to do': materials,
  'A PDF, a recording and a video stand beside the lessons in a class, to read, write on or play': pdfAndSound,
  'Materials on a phone: one sheet to add from, and each opens as what it is': onAPhone,
};
