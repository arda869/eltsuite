// Photos on a phone: the camera in a chat, and the same two ways wherever a photo can be added. The camera itself is the
// phone's own, so here its field is given a photo. Journeys of test/smoke.mjs, with real touches.
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import { drag, fingers, phone, pic, until, wide } from './phone-files.mjs';
import { learner } from './phone-learner.mjs';
import { seedPeople } from './people-seed.mjs';

const top = (p) => p.locator('.pho-sheet:not([data-leaving] *)').last(), still = (p) => p.waitForTimeout(350);
const SECRET = 'TAKEN-AT-HOME';
/** A photo as a phone writes it: large, lying on its side with a note to turn it, and where it was taken. Its top is red. */
async function photo(p, name = 'image.jpg') {
  const data = await p.evaluate(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 4000, height: 3000 }), g = c.getContext('2d');
    for (let x = 0; x < 4000; x += 10) for (let y = 0; y < 3000; y += 10) { g.fillStyle = `hsl(${200 + Math.random() * 60} 50% ${30 + Math.random() * 40}%)`; g.fillRect(x, y, 10, 10); }
    g.fillStyle = '#e00000'; g.fillRect(0, 0, 1200, 3000); // turned a quarter to the right, this side is the top
    return c.toDataURL('image/jpeg', 0.97).split(',')[1];
  });
  const jpg = Buffer.from(data, 'base64'), words = Buffer.from(SECRET + '\0'), tiff = Buffer.alloc(38 + words.length);
  tiff.write('MM\0*', 0, 'latin1'); tiff.writeUInt32BE(8, 4); tiff.writeUInt16BE(2, 8);
  tiff.writeUInt16BE(0x010e, 10); tiff.writeUInt16BE(2, 12); tiff.writeUInt32BE(words.length, 14); tiff.writeUInt32BE(38, 18);
  tiff.writeUInt16BE(0x0112, 22); tiff.writeUInt16BE(3, 24); tiff.writeUInt32BE(1, 26); tiff.writeUInt16BE(6, 30); words.copy(tiff, 38);
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]), head = Buffer.from([0xff, 0xe1, 0, 0]); head.writeUInt16BE(body.length + 2, 2);
  const buffer = Buffer.concat([jpg.subarray(0, 2), head, body, jpg.subarray(2)]);
  assert.ok(buffer.length > 1.5e6 && buffer.includes(SECRET), `the photo is no phone’s: ${buffer.length}`);
  return { name, mimeType: 'image/jpeg', buffer };
}
const heic = { name: 'IMG_2.heic', mimeType: 'image/heic', buffer: Buffer.from('\0\0\0\x18ftypheic\0\0\0\0mif1heic', 'latin1') };
/** A kept picture: small, upright, red at the top, and nothing written in it. */
async function asKept(p, url, what, middle = false) {
  const r = await p.evaluate(async (url) => {
    const blob = await (await fetch(url)).blob(), b = await createImageBitmap(blob), c = Object.assign(document.createElement('canvas'), { width: b.width, height: b.height }), g = c.getContext('2d'); g.drawImage(b, 0, 0);
    return { w: b.width, h: b.height, bytes: blob.size, text: new TextDecoder('latin1').decode(await blob.arrayBuffer()), at: [...g.getImageData(b.width / 2, b.height * .1, 1, 1).data] };
  }, url);
  assert.ok(!r.text.includes(SECRET) && !r.text.includes('Exif'), `${what}: where it was taken is still in it`);
  assert.ok(middle || (r.at[0] > 180 && r.at[1] < 60), `${what}: it lies on its side: ${r.w}x${r.h} ${r.at}`); assert.ok(r.bytes < 1.2e6, `${what}: ${r.bytes} bytes`);
  return r;
}
const pictures = (p, where) => p.evaluate((where) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k, v]) => k.startsWith(where) && /^data:image/.test(v?.data ?? '')).map(([, v]) => v.data), where);
/** Opens the phone's camera with a press, and gives it a photo. */
async function shoot(p, button, file, side = 'environment') {
  const [pick] = await Promise.all([p.waitForEvent('filechooser'), button.tap()]);
  assert.equal(await pick.element().getAttribute('capture'), side, 'the camera doesn’t open'); await pick.setFiles(file);
}
/** The sheet with the two ways, and what else is in it. */
async function ways(p, what, more = []) {
  await top(p).getByText('Photos from this phone').waitFor(); await still(p); assert.deepEqual(await top(p).locator('.pho-row').allInnerTexts(), ['Take a photo', 'Photos from this phone', ...more], what); await fingers(p, '.pho-sheet', what);
}

async function chat(s, BASE, axe) {
  const { lenaChat } = await seedPeople(s.p, BASE), shot = await photo(s.p);
  for (const [w, h, scheme] of [[390, 844], [360, 740, 'dark'], [844, 390]]) {
    const at = `at ${w} px`, p = await phone(s, w, h, scheme), box = p.locator('.chat-box .ProseMirror'), camera = p.locator('.chat-in').getByRole('button', { name: 'Take a photo' }), send = p.getByRole('button', { name: 'Send', exact: true });
    await p.goto(`${BASE}/people?c=${lenaChat}`); await box.waitFor({ timeout: 60000 }); await camera.waitFor();
    await fingers(p, '.chat-box', `the writing bar ${at}`); await wide(p, at); await axe(p, `A camera in the writing bar ${at}`); await pic(p, `photo-bar-${w}`);
    const room = await box.evaluate((e) => { const c = getComputedStyle(e); return e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); }); assert.ok(room >= 150, `the words have ${room} px ${at}`);
    // GIF is in the + menu while the camera is in the bar, and back in the bar with the first word.
    await p.getByRole('button', { name: 'Add', exact: true }).tap(); await top(p).getByText('GIF…').waitFor(); await p.goBack(); await until(p, `the menu stays ${at}`, async () => !(await p.locator('.pho-sheet, .ctx-menu').count()));
    await box.tap(); await p.keyboard.type('Look at this.'); await camera.waitFor({ state: 'detached' }); await p.getByRole('button', { name: 'GIF', exact: true }).waitFor();
    // One that can't be opened says why, and the words stay.
    await p.getByRole('button', { name: 'Add', exact: true }).tap(); const [pick] = await Promise.all([p.waitForEvent('filechooser'), top(p).getByText('Photos from this phone').tap()]); assert.equal(await pick.element().getAttribute('capture'), null); await pick.setFiles(heic);
    await p.getByText(/This browser can’t open HEIC photos/).waitFor(); assert.match(await box.innerText(), /Look at this\./, `the words went ${at}`); await pic(p, `photo-heic-${w}`);
    await box.evaluate((e) => e.editor.commands.clearContent(true)); await p.locator('.fj').getByRole('button', { name: /^(Close|Hide)/ }).first().tap().catch(() => {});
    // One press, a photo, and it waits in the box with Send. Words can go round it.
    await shoot(p, camera, shot); await box.locator('.pic-node img').waitFor(); await send.waitFor(); await camera.waitFor({ state: 'detached' });
    await box.evaluate((e) => e.editor.commands.focus('end')); await p.waitForTimeout(200); await p.keyboard.type('The board today.'); await still(p); await axe(p, `A photo in the writing box ${at}`); await pic(p, `photo-in-box-${w}`);
    await send.tap(); await p.locator('.bub.mine', { hasText: 'The board today.' }).locator('img').first().waitFor(); await camera.waitFor();
    const kept = await pictures(p, `chats/${lenaChat}/media/`); assert.equal(kept.length, 1, at); await asKept(p, kept[0], `a photo in a chat ${at}`);
    await p.context().close();
  }
  // A computer has no camera button, and its + menu is as it was.
  await s.p.goto(`${BASE}/people?c=${lenaChat}`); await s.p.locator('.chat-box .ProseMirror').waitFor(); await s.p.getByRole('button', { name: 'GIF', exact: true }).waitFor(); assert.equal(await s.p.locator('.chat-camera, input[capture]').count(), 0);
  await s.p.getByRole('button', { name: 'Add', exact: true }).click(); await s.p.getByRole('menuitem', { name: 'Picture…' }).waitFor(); assert.equal(await s.p.getByRole('menuitem', { name: 'GIF…' }).count(), 0);
}

// A learner has the camera when their class sends pictures, and not when it doesn't.
async function learners(s, BASE) {
  const demo = await seedPeople(s.p, BASE), key = demo.miaChat;
  const no = (pictures) => s.p.evaluate(async ([id, no]) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'), { db } = await import('/src/lib/firebase.ts'); await updateDoc(doc(db, 'classes', id), { messaging: { no } }); }, [demo.classId, pictures ? [] : ['pictures']]);
  for (const may of [true, false]) {
    await no(may); const { f } = await learner({ ...s, demo }, BASE, { reduce: true }); await f.goto(`${BASE}/people?c=${key}`); await f.locator('.chat-box .ProseMirror').waitFor({ timeout: 60000 }); await still(f);
    await until(f, `the camera is ${may ? 'missing' : 'there'} for a learner`, async () => (await f.locator('.chat-camera').count()) === (may ? 1 : 0)); if (!may) assert.equal(await f.locator('.chat-in').getByRole('button', { name: 'Take a photo' }).count(), 0);
    await f.context().close();
  }
}

async function everywhere(s, BASE, axe) {
  const shot = await photo(s.p);
  for (const [w, h, scheme] of [[390, 844], [360, 740, 'dark']]) {
    const at = `at ${w} px`, p = await phone(s, w, h, scheme);
    // Yourself: the camera at the front.
    await p.goto(`${BASE}/settings#set-group-you`); await p.getByRole('button', { name: 'Change picture' }).tap(); await p.getByRole('button', { name: /^(\+)?\s*(Your|Change) photo$/ }).tap();
    await ways(p, `your photo ${at}`); await axe(p, `Your photo ${at}`); await pic(p, `photo-you-${w}`); await shoot(p, top(p).getByText('Take a photo'), shot, 'user');
    await until(p, `no photo of yourself ${at}`, async () => (await pictures(p, 'photos/')).length === 1); assert.equal((await asKept(p, (await pictures(p, 'photos/'))[0], 'your photo')).w, 256);
    // A file of your own: the two ways are in New, and a photo has its day as its name.
    await p.goto(`${BASE}/my-files?show=files`); await p.getByRole('button', { name: 'New', exact: true }).tap(); await top(p).getByText('Photos from this phone').waitFor(); await still(p); await pic(p, `photo-files-${w}`);
    await shoot(p, top(p).getByText('Take a photo'), shot); await p.getByText(/^Photo \d+ \w+ \d\d\.\d\d\.\d\d$/).first().waitFor(); await asKept(p, (await pictures(p, 'users/teacher1/media/')).at(-1), 'a photo in My Files');
    // Several pages, one after the other, as one PDF.
    await p.goto(`${BASE}/pdf`); await p.locator('.af-row, .af-card, .af-empty').first().waitFor({ timeout: 60000 }); await p.getByRole('button', { name: 'Make', exact: true }).tap(); await p.getByText('Make one from photos').tap(); await ways(p, `a PDF from photos ${at}`);
    await shoot(p, top(p).getByText('Take a photo'), shot); const win = p.getByRole('dialog', { name: 'Make a PDF from photos' }); await win.locator('.pl-join li').first().waitFor();
    for (const n of [2, 3]) { await shoot(p, win.getByText('Take another photo'), shot); await until(p, `no page ${n} ${at}`, async () => (await win.locator('.pl-join li').count()) === n); }
    await axe(p, `A PDF from photos ${at}`); await wide(p, at); await pic(p, `photo-pdf-${w}`);
    await win.getByRole('switch', { name: /Clean up/ }).or(win.getByLabel(/Clean up/)).first().uncheck({ force: true }); await win.getByRole('button', { name: 'Make the PDF' }).tap(); await p.waitForURL(/\/doc\//, { timeout: 60000 });
    await p.context().close();
  }
}

// A class cover, a file for a class, pages for a PDF and a new video.
async function places(s, BASE) {
  const book = await PDFDocument.create(); book.addPage([500, 800]); book.addPage([500, 800]);
  const id = await s.p.evaluate(async (b) => (await import('/src/pdf/pageTools.ts')).newPdf({ uid: 'teacher1', name: 'Arda' }, 'At the market', new Uint8Array(b)), [...(await book.save())]);
  const shot = await photo(s.p), cls = `${BASE}/class/${s.demo.classId}`, p = await phone(s, 390, 844), sheet = () => p.locator('.pho-sheet'), take = () => shoot(p, top(p).getByText('Take a photo'), shot), latest = async (where) => (await pictures(p, where)).at(-1);
  await p.goto(cls); await p.getByRole('button', { name: 'Class actions' }).tap(); await p.getByRole('menuitem', { name: 'Class settings' }).tap(); const win = p.locator('.wn'); await win.getByRole('button', { name: /^Looks/ }).tap();
  await win.getByRole('button', { name: 'Upload a picture…' }).tap(); await ways(p, 'a class cover'); await pic(p, 'photo-cover-390'); await take(); await win.getByRole('radio', { name: 'Your picture' }).or(win.getByTitle('Your picture')).first().waitFor();
  const cover = await asKept(p, await latest(`classes/${s.demo.classId}/media/`), 'a cover', true); assert.equal(cover.w, 1200);
  // A photo as a file for the class: the sheet also has any other file.
  await p.goto(cls); await p.getByRole('button', { name: 'Add', exact: true }).tap(); await top(p).getByText('File', { exact: true }).tap(); const add = p.getByRole('dialog', { name: 'File', exact: true });
  await add.getByRole('button', { name: 'Upload a file' }).tap(); await ways(p, 'a file for a class', ['Another file from this phone']); await take(); await add.getByRole('radio', { name: /^Photo \d/, checked: true }).waitFor();
  // Pages for a PDF after the first one: each photo goes after the one before it.
  const rail = p.locator('.pds-rail'), wide2 = { name: 'board.png', mimeType: 'image/png', buffer: Buffer.from(await p.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 800, height: 400 }); c.getContext('2d').fillRect(0, 0, 9, 9); return c.toDataURL().split(',')[1]; }), 'base64') };
  await p.goto(`${BASE}/doc/${id}`); await p.waitForFunction(() => document.querySelector('.pdf-page')?.dataset.drawn === '1', null, { timeout: 60000 }); await p.waitForTimeout(1500);
  await rail.getByRole('button', { name: 'Prepare', exact: true }).tap(); await p.getByRole('menuitem', { name: 'Arrange pages', exact: true }).tap(); await p.locator('.arr-p').first().tap();
  await p.getByRole('toolbar', { name: 'Actions for the chosen pages' }).last().getByRole('button', { name: 'More' }).tap(); await p.getByText('Add pages after…').tap(); const rows = p.locator('.photo-rows'); await rows.waitFor(); await still(p);
  await shoot(p, rows.getByText('Take a photo'), shot); await p.getByText('1 photo added.').waitFor({ timeout: 40000 }); await pic(p, 'photo-pages-390'); await shoot(p, rows.getByText('Take another photo'), wide2); await p.getByText('2 photos added.').waitFor({ timeout: 40000 });
  const sizes = await p.evaluate(async (id) => (await (await import('/src/pdf/pdfData.ts')).filePdfInfo(id)).pages.map((x) => (x.w > x.h ? 'wide' : Math.round(x.w) === 500 ? 'old' : 'tall')), id); assert.deepEqual(sizes, ['old', 'tall', 'wide', 'old']);
  // A new video can start with a photo.
  await p.goto(`${BASE}/media/video/new`); const start = p.getByRole('button', { name: 'Take a photo' }); await start.waitFor({ timeout: 60000 }); await shoot(p, start, wide2); await p.locator('.pe-clip').first().waitFor({ timeout: 60000 }); assert.equal(await sheet().count(), 0);
  await p.context().close();
}

// The picture window, as a flashcard opens it.
async function making(s, BASE, axe) {
  await s.p.goto(`${BASE}/files`); await s.p.locator('body').waitFor();
  const set = await s.p.evaluate(async () => { const { TEMPLATES } = await import('/src/startPages/catalogue.ts'), { makeFromTemplate } = await import('/src/startPages/make.ts'); return makeFromTemplate(TEMPLATES.flashcards[0], { uid: 'teacher1', name: 'Arda' }); });
  const shot = await photo(s.p), p = await phone(s, 390, 844, 'dark');
  await p.goto(`${BASE}/doc/${set}`); const r = p.locator('.fl-row[data-card]').nth(1); await r.waitFor({ timeout: 60000 }); await still(p); const b = await r.boundingBox();
  await drag(p, [b.x + b.width - 60, b.x + b.width - 240], b.y + 40, b.y + 40); await p.locator('.row-swipe').getByRole('button', { name: 'Picture' }).tap();
  // A card with a word opens on a search for it; Photos and camera is beside that.
  const rows = p.locator('.photo-rows').last(); await still(p); await pic(p, 'photo-search-390'); await p.getByText('Photos and camera').last().tap(); await rows.getByText('Take a photo').waitFor({ timeout: 30000 }); await still(p); await fingers(p, '.photo-rows', 'the picture window'); await axe(p, 'The picture window on a phone'); await pic(p, 'photo-window-390');
  await shoot(p, rows.getByText('Take a photo'), shot); await r.locator('img').first().waitFor({ timeout: 30000 }); await until(p, 'the card’s picture is larger than a card needs', async () => r.locator('img').first().evaluate((i) => i.naturalWidth > 0 && i.naturalWidth <= 2200));
  await asKept(p, await r.locator('img').first().evaluate((i) => i.src), 'a card’s picture');
  await p.context().close();
}

// What learners hand in is kept as a file, so nothing of where it was taken may be in it, made smaller or not.
async function handedIn(s) {
  const shot = await photo(s.p), got = await s.p.evaluate(async (bytes) => {
    const { shrinkPhoto } = await import('/src/lib/uploads.ts'), { withoutPlace } = await import('/src/lib/picturePrepare.ts'), data = (b) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
    const raw = new File([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))], 'image.jpg', { type: 'image/jpeg' }), small = await shrinkPhoto(raw), whole = await withoutPlace(raw), again = await withoutPlace(whole), h = new File(['x'], 'a.heic', { type: 'image/heic' });
    return { small: await data(small), whole: await data(whole), once: again === whole, heic: (await shrinkPhoto(h)) === h };
  }, shot.buffer.toString('base64'));
  const small = await asKept(s.p, got.small, 'made smaller'); assert.deepEqual([small.w, small.h], [1650, 2200]); assert.ok(got.once, 'a photo with nothing written in it is drawn again'); assert.ok(got.heic, 'a HEIC photo that can’t be opened here is lost');
  const text = Buffer.from(got.whole.split(',')[1], 'base64'); assert.ok(!text.includes(SECRET) && !text.includes('Exif'), 'the whole photo says where it was taken');
}

export const phonePhotoJourneys = {
  'Phone photos: the camera is one press away in a chat, and the photo waits with Send': chat,
  'Phone photos: a learner has the camera only when the class sends pictures': learners,
  'Phone photos: your picture, My Files and a PDF of several pages have the same two ways': everywhere,
  'Phone photos: a class cover, a file for a class, more pages for a PDF and a video': places,
  'Phone photos: the picture window of a flashcard takes a photo': making,
  'Phone photos: what is handed in never says where it was taken': handedIn,
};
