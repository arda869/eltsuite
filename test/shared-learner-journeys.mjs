// What a teacher shares with a learner from My Files: a picture and a sound open for that learner, a lesson comes with its
// pictures and sounds and without its answers, and the Share window gives a learner “Can view” only.
import { seedPeople } from './people-seed.mjs';
import { learner } from './rooms-journeys.mjs';

const need = (ok, what) => { if (!ok) throw new Error(what); };
const shot = async (p, name) => { if (process.env.PICTURES) { await p.bringToFront(); await p.mouse.move(4, 700); await p.waitForTimeout(500); await p.screenshot({ path: process.env.PICTURES + name + '.png' }); } };
const put = (p, change, arg) => p.evaluate(([body, arg]) => { const f = JSON.parse(localStorage.mockfs); new Function('f', 'arg', body)(f, arg); localStorage.mockfs = JSON.stringify(f); }, [change, arg]);
const file = (p, path) => p.evaluate((path) => JSON.parse(localStorage.mockfs)[path], path);
/** As firestore.rules has it: a lesson's tasks, scripts and activities' pictures never come to a learner, and nothing of another person's own files. */
const closed = (l, paths) => l.addInitScript((paths) => sessionStorage.setItem('mockfs-faults', JSON.stringify(paths.flatMap((path) => ['get', 'query', 'listen'].map((op) => ({ op, path, count: 999, code: 'permission-denied', rules: true }))))), paths);

/** A picture of a station and a short sound in the teacher's own files. */
const things = async (p) => p.evaluate(async () => {
  const { archiveAdd, saveSound } = await import('/src/lib/archive.ts'), { saveImage } = await import('/src/lib/media.ts'), space = 'user:teacher1';
  const c = Object.assign(document.createElement('canvas'), { width: 640, height: 400 }), g = c.getContext('2d');
  const box = (fill, ...at) => { g.fillStyle = fill; g.fillRect(...at); };
  box('#cfe3ee', 0, 0, 640, 400); box('#8a938c', 0, 300, 640, 100); box('#b5543c', 60, 130, 520, 150); for (let i = 0; i < 6; i++) box('#f4eed8', 85 + i * 82, 160, 56, 50); box('#3b3f42', 60, 280, 520, 12);
  const pic = await saveImage(space, await new Promise((r) => c.toBlob(r, 'image/png')));
  const rate = 8000, n = rate * 2, v = new DataView(new ArrayBuffer(44 + n * 2)), s = (at, t) => [...t].forEach((x, i) => v.setUint8(at + i, x.charCodeAt(0)));
  s(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.sin(i / 6) * 6000 * Math.sin((i / n) * Math.PI), true);
  const script = [{ t: 0, text: 'The train now standing at platform four.' }], { mediaId } = await saveSound(space, new Blob([v.buffer], { type: 'audio/wav' }), { title: 'Platform four', script, duration: 2 });
  await archiveAdd('teacher1', { kind: 'image', name: 'At the station', folder: '', tags: [], size: 4000, home: { classId: space, mediaId: pic } });
  await archiveAdd('teacher1', { kind: 'audio', name: 'Platform four', folder: '', tags: [], size: 32000, home: { classId: space, mediaId }, script, duration: 2 });
  return { pic, sound: mediaId };
});
const lesson = (p, ids) => put(p, `
  const t = (text) => ({ type: 'text', text }), para = (...c) => ({ type: 'paragraph', content: c });
  f['sharedDocs/train-file'] = { kind: 'lesson', title: 'Catching a train', mode: 'devices', ltype: 'lesson', docKey: 'train-file', owner: 'teacher1', ownerName: 'Arda', members: {}, memberIds: [], path: '', createdAt: Date.now(), updatedAt: Date.now() };
  const task = (key, order, title, content) => { f['sharedDocs/train-file/tasks/' + key] = { order, kind: 'task', title, instructions: 'Listen and complete the sentence.', content: { type: 'doc', content } }; f['sharedDocs/train-file/taskNotes/' + key] = { text: 'Teachers only: play it twice.' }; };
  task('look', 0, 'At the station', [{ type: 'picture', attrs: { id: 'p1', src: 'media:' + arg.pic, alt: 'A red train at a station' } }, { type: 'media', attrs: { media: arg.sound, title: 'Platform four', scriptMode: 'button' } }, para(t('The train is at platform '), { type: 'gap', attrs: { id: 'g1', answers: ['four'] } }, t('.'))]);
  task('speak', 1, 'Explain the word', [{ type: 'communicativeActivity', attrs: { id: 'a1', kind: 'taboo', instruction: 'Explain the word. Don’t say the words under it.', items: [{ id: 'c1', text: 'ticket', words: ['train', 'buy'] }] } }]);
`, ids);
const shows = (l) => l.waitForFunction(() => [...document.querySelectorAll('.task-frame img, .sp-media img')].some((i) => i.complete && i.naturalWidth === 640), null, { timeout: 20000 });
/** Plays it, and waits until it has moved on. */
const plays = async (l, at) => { await l.locator(at).getByRole('button', { name: /^Play/ }).first().click(); await l.locator(at).getByRole('button', { name: /^Pause/ }).first().waitFor({ timeout: 15000 }); };

export const sharedLearnerJourneys = ({ session, BASE }) => ({
  'Shared with a learner: a picture and a sound from My Files open for the learner they were sent to, and close when the sharing stops': async (b) => {
    const s = await session(b), { p } = s, d = await seedPeople(p, BASE); await things(p);
    await p.goto(`${BASE}/people?c=${d.miaChat}`); await p.locator('.chat-plus').first().click(); await p.getByRole('menuitem', { name: 'File from My Files…' }).click();
    const w = p.getByRole('dialog', { name: 'Share a file' }); for (const n of [/At the station/, /Platform four/]) await w.getByRole('button', { name: n }).click();
    await w.getByRole('button', { name: 'Share 2 files' }).click(); await w.waitFor({ state: 'detached' });
    const l = await learner(s, BASE, 'Mia', false); await closed(l, ['users/teacher1/']); await l.bringToFront();
    for (const [name, sound] of [['At the station'], ['Platform four', true]]) {
      // (the card says who it is from, and not to make a copy: a learner has no files)
      await l.goto(`${BASE}/messages?c=${d.miaChat}`); await l.locator('.bub-share').filter({ hasText: name }).click();
      const win = l.getByRole('dialog', { name: 'Shared with you' }); await win.getByText('Shared by').waitFor({ timeout: 15000 });
      if (sound) await plays(l, '.sp-media'); else await shows(l);
      for (const words of ['Make a copy', 'My Files']) need(!await l.getByText(words).count(), `${name}: a learner reads “${words}”`);
      await shot(l, sound ? 'learner-sound-window' : 'learner-picture-window');
    }
    const [id] = await p.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k, v]) => /^shares\/[^/]+$/.test(k) && v.title === 'At the station').map(([k]) => k.split('/')[1]));
    await l.goto(`${BASE}/s/${id}`); await shows(l); await l.getByText('shared this with you.').waitFor(); need(!await l.getByText('Make a copy').count(), 'The page offers a copy'); await shot(l, 'learner-picture-page');
    await l.setViewportSize({ width: 390, height: 844 }); need(await l.evaluate(() => document.documentElement.scrollWidth <= 390), 'The phone page is too wide'); await shot(l, 'learner-picture-phone'); await l.setViewportSize({ width: 1280, height: 900 });
    need(!Object.keys(await l.evaluate(() => JSON.parse(localStorage.mockfs))).some((k) => /^users\/(?!teacher1).*\/received\//.test(k)), 'A learner has a “Shared with me”');
    // The teacher stops: the same page, and the card in the chat, say what to do.
    await p.evaluate(async (id) => (await import('/src/lib/sharing.ts')).stopShare(id), id);
    await l.reload(); await l.getByRole('heading', { name: 'You can’t open this' }).waitFor(); await shot(l, 'learner-picture-stopped');
    return s;
  },
  'Shared with a learner: a lesson comes with its picture and sound, without its answers, and they come after Check answers': async (b) => {
    const s = await session(b), { p } = s, d = await seedPeople(p, BASE); await lesson(p, await things(p));
    await p.goto(`${BASE}/people?c=${d.miaChat}`); await p.locator('.chat-plus').first().click(); await p.getByRole('menuitem', { name: 'File from My Files…' }).click();
    const w = p.getByRole('dialog', { name: 'Share a file' }); await w.getByRole('button', { name: /Catching a train/ }).click(); await w.getByRole('button', { name: /^Share/ }).last().click(); await w.waitFor({ state: 'detached' });
    const l = await learner(s, BASE, 'Mia', false), came = []; await closed(l, ['users/teacher1/', 'sharedDocs/train-file/tasks', 'sharedDocs/train-file/taskNotes', 'sharedDocs/train-file/mediaScripts', 'sharedDocs/train-file/activityMedia']);
    l.on('console', (m) => came.push(m.text())); await l.bringToFront(); await l.goto(`${BASE}/messages?c=${d.miaChat}`); await l.locator('.msg-file').filter({ hasText: 'Catching a train' }).click(); await l.waitForURL('**/doc/**');
    await l.locator('.task-frame input').first().waitFor({ timeout: 20000 }); await shows(l); await plays(l, '.task-frame'); await shot(l, 'learner-lesson');
    // The script opens as its teacher chose, and comes from the server.
    await l.locator('.task-frame').getByRole('button', { name: 'Show the script' }).first().click(); await l.getByText('The train now standing').first().waitFor(); await shot(l, 'learner-lesson-script');
    // No answer anywhere in what the page holds, before the learner has given theirs: everything that can be reached from
    // React's tree is looked at, whatever it is called and however deep it is.
    const holds = () => l.evaluate(() => {
      const root = document.getElementById('root'), seen = new Set(), next = [[root[Object.keys(root).find((k) => k.startsWith('__reactContainer'))], 'page']];
      while (next.length) {
        const [v, at] = next.pop(); if (!v || !['object', 'function'].includes(typeof v) || seen.has(v) || v instanceof Node || v === window) continue; seen.add(v);
        const inside = v instanceof Map ? [...v] : v instanceof Set ? [...v].map((x, n) => [n, x]) : Object.entries(Object.getOwnPropertyDescriptors(v)).map(([k, d]) => [k, d.value]);
        for (const [k, x] of inside) { if (x === 'four') return `${at}.${String(k)}`.slice(-300); next.push([x, `${at}.${String(k)}`]); }
      }
      return seen.size > 1000 ? '' : `only ${seen.size} things looked at`;
    });
    need(!await holds(), 'The answer is in the page: ' + await holds());
    await l.locator('.task-frame input').first().fill('five'); await l.getByRole('button', { name: 'Check answers' }).click(); await l.getByRole('button', { name: 'Try again' }).waitFor(); await l.locator('.task-frame').getByText('four', { exact: true }).first().waitFor(); need(await holds(), 'This check can’t find an answer that is there'); await shot(l, 'learner-lesson-checked');
    // An activity for a class is done there.
    await l.locator('.task-pick').nth(1).click(); await l.getByText('You do this activity in class with your teacher.').waitFor(); need(!await l.getByText('ticket').count(), 'A card of the activity came with it'); await shot(l, 'learner-lesson-activity');
    // The connection goes: the answers stay, and it can be checked again.
    await l.locator('.task-pick').first().click(); await l.getByRole('button', { name: 'Try again' }).click(); await l.locator('.task-frame input').first().fill('four'); await l.evaluate(() => localStorage.setItem('mock-shared-lesson-down', '1'));
    await l.getByRole('button', { name: 'Check answers' }).click(); await l.getByText('We couldn’t check your answers just now.', { exact: false }).waitFor(); need(await l.locator('.task-frame input').first().inputValue() === 'four', 'The answer went'); await shot(l, 'learner-lesson-check-failed');
    await l.evaluate(() => localStorage.removeItem('mock-shared-lesson-down')); await l.getByRole('button', { name: 'Check answers' }).click(); await l.getByRole('button', { name: 'Try again' }).waitFor();
    // A colleague has the picture and the sound too, in the lesson and in a copy of it.
    await put(p, "const d = f['sharedDocs/train-file'], swap = (k) => { if (k.startsWith('users/teacher1/media/')) { f['users/t-lena/media/' + k.split('/').pop()] = f[k]; delete f[k]; } }; Object.keys(f).forEach(swap); for (const k of Object.keys(f)) if (/^sharedDocs\\/train-file\\/(media|mediaScripts)\\//.test(k)) delete f[k]; d.owner = 't-lena'; d.ownerName = 'Lena Park'; d.members = { teacher1: { name: 'Arda', role: 'edit' } }; d.memberIds = ['teacher1'];");
    await p.bringToFront(); await p.goto(`${BASE}/doc/train-file`); await shows(p); await shot(p, 'colleague-lesson');
    const copy = await p.evaluate(async () => { const { copyFile } = await import('/src/lib/copyFile.ts'), f = JSON.parse(localStorage.mockfs); const id = await copyFile({ id: 'train-file', ...f['sharedDocs/train-file'] }, { uid: 'teacher1', name: 'Arda' }, null, 'My train lesson'); return { id, all: JSON.parse(localStorage.mockfs) }; });
    const pic = copy.all[`sharedDocs/${copy.id}/tasks/look`].content.content[0].attrs.src.slice(6), sound = copy.all[`sharedDocs/${copy.id}/tasks/look`].content.content[1].attrs.media;
    need(copy.all['users/teacher1/media/' + pic]?.data, 'The copy’s picture isn’t in the teacher’s own files'); need(copy.all['users/teacher1/media/' + sound]?.script?.length, 'The copy’s sound isn’t in the teacher’s own files, or has lost its script');
    return s;
  },
  'Shared with a learner: a PDF from My Files in a lesson opens for the learner and for a colleague, with only the pages chosen': async (b) => {
    const s = await session(b), { p } = s; await seedPeople(p, BASE); await lesson(p, await things(p));
    await put(p, "f['sharedDocs/train-file/tasks/look'].content = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Look at the worksheet.' }] }] }; f['sharedDocs/train-file/tasks/look'].instructions = 'Complete the worksheet.'; delete f['sharedDocs/train-file/tasks/speak'];");
    // Two pages: the worksheet, with a link to the page after it, and the answers.
    await p.evaluate(async () => {
      const { PDFDocument, StandardFonts, PDFName, rgb } = await import('/node_modules/pdf-lib/dist/pdf-lib.esm.js'), out = await PDFDocument.create(), font = await out.embedFont(StandardFonts.Helvetica), one = out.addPage([595, 842]), two = out.addPage([595, 842]);
      one.drawText('At the station', { x: 60, y: 760, size: 26, font }); ['1  The train is on platform ____.', '2  It leaves at ____.', '3  A return ticket is ____ pounds.'].forEach((t, i) => one.drawText(t, { x: 60, y: 700 - i * 44, size: 15, font })); two.drawRectangle({ x: 0, y: 0, width: 595, height: 842, color: rgb(0.8, 0.1, 0.1) }); two.drawText('SECRET ANSWERS', { x: 60, y: 760, size: 26, font });
      const link = out.context.register(out.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [60, 540, 200, 560], Dest: [two.ref, 'Fit'] })); one.node.set(PDFName.of('Annots'), out.context.obj([link]));
      const { newPdf } = await import('/src/pdf/pageTools.ts'); await newPdf({ uid: 'teacher1', name: 'Arda' }, 'Station worksheet', await out.save());
    });
    await p.goto(`${BASE}/doc/train-file`); await p.locator('.task-frame, .frame-inner').first().waitFor({ timeout: 30000 }); await p.getByRole('button', { name: 'Add to task' }).first().click(); await p.getByRole('dialog').waitFor(); await p.keyboard.type('pdf', { delay: 40 }); await p.waitForTimeout(400); await p.keyboard.press('Enter');
    const w = p.getByRole('dialog', { name: 'Add a PDF' }); await w.getByRole('button', { name: /Station worksheet/ }).click(); await w.getByLabel('To page').fill('1'); await w.getByText('1 of 2 pages selected', { exact: false }).waitFor(); await w.getByRole('button', { name: /^Add/ }).last().click(); await w.waitFor({ state: 'detached', timeout: 20000 });
    const drawn = (x, where = '') => x.waitForFunction((at) => [...document.querySelectorAll(at + ' .pdf-stack canvas')].some((c) => { if (c.width < 100) return false; const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let ink = 0; for (let i = 0; i < px.length; i += 4) if (px[i] < 120 && px[i + 3] > 200) ink++; return ink > 200; }), where, { timeout: 30000 });
    await drawn(p); await shot(p, 'pdf-teacher'); await p.waitForFunction(() => /pdfBlock/.test(JSON.stringify(Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith('sharedDocs/train-file/tasks/')))), null, { timeout: 20000 });
    const l = await learner(s, BASE, 'Mia', false); const me = await l.evaluate(async () => (await import('/src/lib/firebase.ts')).auth.currentUser.uid); await put(p, "const d = f['sharedDocs/train-file']; d.members = { [arg]: { role: 'view', name: 'Mia' } }; d.memberIds = [arg];", me);
    await closed(l, ['users/teacher1/', 'sharedDocs/train-file/tasks', 'sharedDocs/train-file/taskNotes', 'sharedDocs/train-file/mediaScripts']); await l.bringToFront(); await l.goto(`${BASE}/doc/train-file`); await drawn(l); await shot(l, 'pdf-learner');
    // What the learner could save: one page, and nothing of the other one anywhere in the file.
    const has = await l.evaluate(async () => {
      const f = JSON.parse(localStorage.mockfs), [at, m] = Object.entries(f).find(([k, v]) => /^sharedDocs\/train-file\/media\/[^/]+$/.test(k) && v.kind === 'pdf'), { fromBase64 } = await import('/src/pdf/pdfData.ts'), { PDFDocument, PDFDict, PDFName } = await import('/node_modules/pdf-lib/dist/pdf-lib.esm.js');
      const bytes = new Uint8Array(Array.from({ length: m.parts }, (_, k) => [...fromBase64(f[at + '_p' + k].data)]).flat()), pdf = await PDFDocument.load(bytes); return { pages: pdf.getPageCount(), any: pdf.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFDict && o.get(PDFName.of('Type')) === PDFName.of('Page')).length };
    });
    need(has.pages === 1 && has.any === 1, 'The learner’s file has more than the page chosen: ' + JSON.stringify(has));
    // A colleague it is shared with has it too: the teacher’s own files are somebody else’s now.
    await put(p, "const d = f['sharedDocs/train-file']; for (const k of Object.keys(f)) if (k.startsWith('users/teacher1/media/')) { f['users/t-lena/media/' + k.split('/').pop()] = f[k]; delete f[k]; } d.owner = 't-lena'; d.ownerName = 'Lena'; d.members = { teacher1: { role: 'view', name: 'Arda' } }; d.memberIds = ['teacher1'];");
    await p.bringToFront(); await p.goto(`${BASE}/doc/train-file`); await drawn(p); await shot(p, 'pdf-colleague');
    return s;
  },
  'Shared with a learner: pages taken from the middle of a PDF keep their page numbers in the lesson': async (b) => {
    const s = await session(b), { p } = s; await seedPeople(p, BASE); await lesson(p, await things(p));
    await put(p, "f['sharedDocs/train-file/tasks/look'].content = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Look at the pages.' }] }] }; delete f['sharedDocs/train-file/tasks/speak'];");
    await p.evaluate(async () => {
      const { PDFDocument, StandardFonts } = await import('/node_modules/pdf-lib/dist/pdf-lib.esm.js'), out = await PDFDocument.create(), font = await out.embedFont(StandardFonts.Helvetica); for (let n = 1; n <= 4; n++) out.addPage([595, 842]).drawText(`This is page ${n}`, { x: 60, y: 760, size: 26, font });
      const { newPdf } = await import('/src/pdf/pageTools.ts'); await newPdf({ uid: 'teacher1', name: 'Arda' }, 'Four pages', await out.save());
    });
    await p.goto(`${BASE}/doc/train-file`); await p.locator('.task-frame, .frame-inner').first().waitFor({ timeout: 30000 }); await p.getByRole('button', { name: 'Add to task' }).first().click(); await p.getByRole('dialog').waitFor(); await p.keyboard.type('pdf', { delay: 40 }); await p.waitForTimeout(400); await p.keyboard.press('Enter');
    const w = p.getByRole('dialog', { name: 'Add a PDF' }); await w.getByRole('button', { name: /Four pages/ }).click(); await w.getByLabel('To page').fill('3'); await w.getByLabel('From page').fill('2'); await w.getByText('2 of 4 pages selected', { exact: false }).waitFor(); await w.getByRole('button', { name: /^Add/ }).last().click(); await w.waitFor({ state: 'detached', timeout: 20000 });
    const pages = async (x, who) => { await x.locator('.pdf-stack canvas.pdf-page').nth(1).waitFor({ timeout: 30000 }); await x.locator('.pdf-stack .textLayer').getByText('This is page 2').first().waitFor({ state: 'attached', timeout: 30000 }); const got = await x.locator('.pdf-stack canvas.pdf-page').evaluateAll((l) => l.map((c) => c.getAttribute('aria-label')).join()); need(got === 'Page 2,Page 3', `${who} has ${got}`); };
    await pages(p, 'The teacher'); await p.waitForFunction(() => /"begins":1/.test(JSON.stringify(Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith('sharedDocs/train-file/tasks/')))), null, { timeout: 20000 });
    const l = await learner(s, BASE, 'Mia', false); const me = await l.evaluate(async () => (await import('/src/lib/firebase.ts')).auth.currentUser.uid); await put(p, "const d = f['sharedDocs/train-file']; d.members = { [arg]: { role: 'view', name: 'Mia' } }; d.memberIds = [arg];", me);
    await l.bringToFront(); await l.goto(`${BASE}/doc/train-file`); await pages(l, 'The learner'); await shot(l, 'pdf-page-numbers');
    return s;
  },
  'Shared with a learner: in a lesson’s Share window a learner gets “Can view” only, with the reason, beside colleagues who can edit': async (b) => {
    const s = await session(b), { p } = s; await seedPeople(p, BASE); await lesson(p, await things(p)); await p.goto(`${BASE}/doc/train-file`);
    await p.getByRole('button', { name: 'Share', exact: true }).first().click(); const w = p.getByRole('dialog', { name: /Share/ }).first(), add = w.getByRole('combobox').first(); await add.waitFor();
    const pick = async (name) => { await add.fill(name); await p.getByRole('option', { name: new RegExp(name) }).first().click(); };
    await pick('Mia'); await w.getByText('Learners can only view a lesson.', { exact: false }).waitFor(); need(!await w.locator('.s2-sel').count(), 'There is something to choose for a learner'); await w.getByText('Can view', { exact: true }).waitFor(); await shot(p, 'share-learner');
    await pick('Lena'); await w.getByLabel('What colleagues can do').waitFor(); await w.getByText('Colleagues work in the same file', { exact: false }).waitFor(); await shot(p, 'share-both');
    await w.getByRole('button', { name: /^(Send|Share)$/ }).click(); await w.getByText('Shared with Mia and Lena.', { exact: false }).waitFor();
    const members = Object.values((await file(p, 'sharedDocs/train-file')).members), role = (n) => members.find((m) => m.name.startsWith(n))?.role; need(role('Mia') === 'view' && role('Lena') === 'edit', 'They got ' + JSON.stringify(members));
    const row = w.getByLabel(/^What Mia/).first(); await row.waitFor(); need((await row.innerText()).trim() === 'Can view', 'Mia’s row says ' + await row.innerText()); await row.click(); const offers = (await p.getByRole('option').allInnerTexts()).map((x) => x.trim()).join(); need(offers === 'Can view,Remove access', 'Mia’s row offers ' + offers); await shot(p, 'share-people');
    return s;
  },
});
