// Screenshots of the real app for the public pages (spec D1–D3): one B1 adult lesson, "Expressing
// opinions" (test/public-shots-lesson.js), in the mock app. Never fake HTML: every picture is the app.
// Start the mock app:  node node_modules/vite/bin/vite.js --config test/vite.config.ts --port 5197
// Then:  BASE=http://127.0.0.1:5197 node test/public-shots.mjs [names…]
// PNGs go to outputs/public-shots for review; each is also saved to public/shots as WebP.
// Laptop shots are 1440 × 900 at 2x; phone shots 390 × 797 (the screen under the status bar) at 3x;
// paper shots are one A4 page. Alt text for each lives in src/public/shots.ts.
import { chromium } from 'playwright';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { PRONUNCIATION } from './public-shots-lesson.js';

const BASE = process.env.BASE || 'http://127.0.0.1:5197';
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const root = new URL('..', import.meta.url).pathname;
const raw = root + 'outputs/public-shots/', out = root + 'public/shots/';
mkdirSync(raw, { recursive: true }); mkdirSync(out, { recursive: true });

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const laptop = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: 'light', reducedMotion: 'reduce' });
const p = await laptop.newPage();
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300)));
await p.goto(BASE + '/dev.html?seed&as=teacher');
await p.waitForFunction(() => !!window.__mockReady); await p.evaluate(() => window.__mockReady);
const demo = await p.evaluate(async () => (await import('/test/public-shots-seed.ts')).seedPublicShots());
await p.evaluate(async () => (await import('/test/public-hub-seed.ts')).seedPublicHub());
const lessonUrl = `/class/${demo.classId}/lesson/${demo.itemId}`;
// A class that is up and running: its video room, six of the eight learners in the lesson with answers to the
// first task, a second class with a name of its own, and a week with lessons and a meeting in it.
await p.evaluate(async ({ classId, itemId, taskIds }) => {
  const { Timestamp, collection, doc, getDocs, setDoc } = await import('/test/mock/firestore.ts');
  const { PHRASES } = await import('/test/public-shots-lesson.js');
  const db = {}, hour = 36e5, other = localStorage.mockdemo ? JSON.parse(localStorage.mockdemo).classId : '';
  await setDoc(doc(db, 'classes', classId), { video: { url: 'mock:class?n=1', room: 'c-b1' } }, { merge: true });
  if (other) await setDoc(doc(db, 'classes', other), { name: 'A2 Evening', video: { url: 'mock:class?n=2', room: 'c-a2' } }, { merge: true });
  const gaps = []; JSON.stringify(PHRASES.content, (k, v) => { if (v?.type === 'gap') gaps.push(v.attrs); return v; });
  const learners = (await getDocs(collection(db, 'classes', classId, 'learners'))).docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.displayName.localeCompare(b.displayName));
  for (const [i, l] of learners.slice(0, 6).entries()) {
    const done = [6, 6, 4, 6, 3, 5][i], wrong = [-1, 4, 2, -1, -1, 1][i];
    const responses = Object.fromEntries(gaps.slice(0, done).map((g, n) => [g.id, n === wrong ? 'idea' : g.answers[0]]));
    await setDoc(doc(db, 'classes', classId, 'presence', l.authUid ?? l.id), { name: l.displayName, learnerId: l.id, itemId, taskId: taskIds[0], at: Timestamp.fromMillis(Date.now() + 2 * hour) });
    await setDoc(doc(db, 'classes', classId, 'answers', `${taskIds[0]}_${l.authUid}`), { learnerUid: l.authUid, learnerId: l.id, itemId, taskId: taskIds[0], responses, checked: done === 6, ...(done === 6 ? { score: wrong < 0 ? 6 : 5, total: 6, submittedAt: Date.now() - (i + 1) * 6e4 } : {}) });
  }
  const monday = new Date(); monday.setHours(0, 0, 0, 0); monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
  const at = (day, h, m = 0) => { const t = new Date(monday); t.setDate(t.getDate() + day); t.setHours(h, m); return t.getTime(); };
  const base = { owner: 'teacher1', ownerName: 'Arda', weeks: 1, live: null, at: 1 };
  const plan = [['class', 'B1 Adults', classId, at(0, 10), 90], ['class', 'A2 Evening', other, at(1, 18), 60], ['class', 'B1 Adults', classId, at(2, 10), 90], ['meeting', 'Planning with Sam', null, at(3, 14), 30], ['class', 'A2 Evening', other, at(3, 18), 60], ['class', 'B1 Adults', classId, at(4, 10), 90]];
  for (const [i, [kind, title, c, start, mins]] of plan.entries()) if (kind === 'meeting' || c) await setDoc(doc(db, 'sessions', 'week' + i), { ...base, kind, title, classId: c, itemId: c === classId ? itemId : null, start, mins, online: true });
}, demo);
console.log('seeded', demo);

const quiet = async (page = p) => {
  await page.addStyleTag({ content: '.dock-bar,.dock-wins,.feature-discovery,.fd-tip,.pml-pop{display:none!important} *{caret-color:transparent!important}' });
  await page.waitForTimeout(500);
};
// ready: something the page only shows once it is all there. A busy computer can take many seconds.
const go = async (path, wait = 2500, page = p, ready = '') => {
  await page.goto(BASE + path);
  if (ready) await page.locator(ready).first().waitFor({ timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('.loader') && !document.body.textContent.includes('One moment'), null, { timeout: 20000 }).catch(() => console.log('still loading', path));
  await page.waitForTimeout(wait);
  await quiet(page);
};
// The editor remembers Screen or Paper; every shot says which it wants.
const editor = async () => {
  await go(lessonUrl, 2000);
  await p.locator('.task-list').first().waitFor().then(()=>p.evaluate(()=>(localStorage.setItem('ll.sheetView',''),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'screen'})))));
  await p.waitForTimeout(1500);
  await p.locator('.frame-body .ProseMirror').first().waitFor();
};
// The pointer rests at the bottom of the window, so nothing in the picture lights up.
const task = async (n) => { await p.locator('.task-list .task-row').nth(n).click(); await p.mouse.move(720, 899); await p.evaluate(() => document.activeElement?.blur()); await p.waitForTimeout(1500); };
const paper = async () => { await p.locator('.task-list').first().waitFor().then(()=>p.evaluate(()=>(localStorage.setItem('ll.sheetView','1'),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'paper'}))))); await p.locator('.sh-sheet').first().waitFor(); await p.waitForTimeout(2000); };
const sheet = async (n, page = p) => { const box = await page.locator('.sh-sheet').nth(n).boundingBox(); return page.screenshot({ clip: box }); };

async function toWebp(png, width, quality = 0.86) {
  const page = await laptop.newPage();
  const data = await page.evaluate(async ({ b64, width, quality }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = width; c.height = Math.round(img.height * width / img.width);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/webp', quality).split(',')[1];
  }, { b64: png.toString('base64'), width, quality });
  await page.close();
  return Buffer.from(data, 'base64');
}
// Two real captures side by side on the paper view's grey (T3: Learner A and Learner B).
async function sideBySide(a, b) {
  const page = await laptop.newPage();
  const data = await page.evaluate(async ({ a, b }) => {
    const load = async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); return i; };
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    const c = document.createElement('canvas'); c.width = 2880; c.height = 1800;
    const g = c.getContext('2d'); g.fillStyle = '#e7e5e0'; g.fillRect(0, 0, c.width, c.height);
    const pad = 96, gap = 64, boxW = (c.width - 2 * pad - gap) / 2, boxH = c.height - 2 * pad;
    g.shadowColor = 'rgba(38,36,32,.18)'; g.shadowBlur = 36; g.shadowOffsetY = 12;
    [ia, ib].forEach((im, n) => {
      const k = Math.min(boxW / im.width, boxH / im.height), w = im.width * k, h = im.height * k;
      g.drawImage(im, pad + n * (boxW + gap) + (boxW - w) / 2, pad + (boxH - h) / 2, w, h);
    });
    return c.toDataURL('image/png').split(',')[1];
  }, { a: a.toString('base64'), b: b.toString('base64') });
  await page.close();
  return Buffer.from(data, 'base64');
}

// A reflective journal page in a Collab document, blank or filled in.
let notes = '';
const journal = async (fields) => {
  notes ||= await p.evaluate(async () => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc', 'Teaching notes'));
  await go('/doc/' + notes, 3000);
  await p.locator('.ProseMirror[contenteditable="true"]').first().waitFor();
  await p.evaluate((fields) => {
    const ed = document.querySelector('.ProseMirror').editor;
    ed.commands.setContent({ type: 'doc', content: [
      { type: 'studioForm', attrs: { id: 'reflection-1', kind: 'reflection', title: 'After “Expressing opinions”', fields, examples: [] } },
      { type: 'paragraph' },
    ] });
    ed.commands.blur();
  }, fields);
  await p.waitForTimeout(1500); await p.mouse.move(0, 890);
  return p.screenshot();
};
const REFLECTION = {
  context: 'B1 Adults, eight learners. The opinions board game.',
  notice: 'Two people did most of the talking. The others nodded, but gave no reasons.',
  interpretation: 'They may have needed time to think before speaking to the whole group.',
  alternatives: 'The questions may have felt too personal.',
  next: 'One minute to plan with a partner before each turn.',
};
// The class report for the lesson, by lesson.
const report = async () => {
  await go(`/class/${demo.classId}`, 2000);
  await p.getByRole('button', { name: 'Reports', exact: true }).click(); await p.waitForTimeout(1000);
  await p.getByRole('button', { name: /^Expressing opinions/ }).first().click().catch(() => {});
  await p.waitForTimeout(1500); await quiet();
};
async function learner(viewport, scale, extra = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale, colorScheme: 'light', reducedMotion: 'reduce', ...extra });
  const store = await p.evaluate(() => JSON.stringify(localStorage));
  await ctx.addInitScript((store) => { if (!sessionStorage.getItem('shots-copied')) { for (const [k, v] of Object.entries(JSON.parse(store))) localStorage.setItem(k, v); sessionStorage.setItem('shots-copied', '1'); } }, store);
  const q = await ctx.newPage();
  await q.goto(BASE + '/dev.html?as=Maya'); await q.waitForFunction(() => !!window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1');
  return { ctx, q };
}

const shots = {
  // H1: the same activity three ways. The lesson editor on a laptop…
  async 'h1-laptop'() { await editor(); await task(0); return p.screenshot(); },
  // …the learner's screen on a phone…
  async 'h1-phone'() {
    const phone = await browser.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: 'light', reducedMotion: 'reduce' });
    const store = await p.evaluate(() => JSON.stringify(localStorage));
    await phone.addInitScript((store) => { if (!sessionStorage.getItem('shots-copied')) { for (const [k, v] of Object.entries(JSON.parse(store))) localStorage.setItem(k, v); sessionStorage.setItem('shots-copied', '1'); } }, store);
    const q = await phone.newPage();
    await q.goto(BASE + '/dev.html?as=Maya'); await q.waitForFunction(() => !!window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1');
    await go(`/learn/${demo.itemId}?task=${demo.taskIds[0]}`, 3000, q);
    await q.locator('input.gap-input').first().fill('opinion').catch(() => {});
    await q.locator('input.gap-input').nth(1).fill('think').catch(() => {});
    await q.waitForTimeout(500);
    const png = await q.screenshot(); await phone.close(); return png;
  },
  // …and the A4 page it prints as.
  async 'h1-paper'() { await p.setViewportSize({ width: 1440, height: 2000 }); await editor(); await paper(); await p.getByRole('button', { name: 'Expand page' }).click(); await p.getByRole('radio', { name: 'Whole page' }).click(); await p.waitForTimeout(1500); const png = await sheet(0); await p.setViewportSize({ width: 1440, height: 900 }); return png; },
  // T1: the D3 sentence marked with Collab's own pronunciation tools.
  async t1() {
    await go('/collab', 1500);
    await p.getByRole('button', { name: '+ New document' }).click(); await p.waitForTimeout(1500);
    const id = await p.evaluate(() => Object.keys(JSON.parse(localStorage.mockfs)).filter((k) => /^sharedDocs\/[^/]+$/.test(k)).pop().split('/')[1]);
    await p.evaluate(async ({ id, title }) => { const { updateDoc, doc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, 'sharedDocs', id), { title }); }, { id, title: PRONUNCIATION.title });
    await go('/doc/' + id, 1500); await p.waitForFunction(() => document.querySelector('.ProseMirror')?.editor);
    // The marks a teacher draws on the board, kept with the lesson (test/public-shots-lesson.js).
    await p.evaluate((content) => {
      const ed = document.querySelector('.ProseMirror').editor;
      ed.commands.setContent(content);
      ed.commands.blur();
    }, PRONUNCIATION.content);
    await p.waitForTimeout(1500);
    return p.screenshot();
  },
  // T2: the board game with opinion questions, as the teacher runs it.
  async t2() {
    await editor(); await task(1);
    await p.locator('.ca-editor-node').first().evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await p.waitForTimeout(800);
    return p.screenshot();
  },
  // T3: Learner A's and Learner B's pages, side by side.
  async t3() {
    // Each version as its learner sees it, in the editor's As a learner view: answers hidden.
    await editor(); await task(2);
    await p.getByRole('button', { name: /^Editing/ }).click();
    await p.getByRole('menuitemradio', { name: /As a learner/ }).click(); await p.waitForTimeout(2000);
    const card = async () => {
      const head = await p.locator('h1:visible, h2:visible, h3:visible', { hasText: 'What do they think?' }).first().boundingBox({ timeout: 5000 }).catch(async (e) => { await p.screenshot({ path: 'test-artifacts/s14/t3-fail.png' }); throw e; });
      const table = await p.locator('table:visible').first().boundingBox({ timeout: 5000 }).catch(async (e) => { await p.screenshot({ path: 'test-artifacts/s14/t3-fail2.png' }); throw e; });
      const y = head.y - 64, x = Math.min(head.x, table.x) - 24;
      return p.screenshot({ clip: { x, y, width: Math.max(table.x + table.width, 1100) + 24 - x, height: table.y + table.height + 32 - y } });
    };
    const a = await card();
    await p.locator('.task-list').getByText('Learner B', { exact: true }).click(); await p.waitForTimeout(1500);
    // Choosing a version goes back to editing, so look as a learner again.
    if (await p.getByRole('button', { name: /^Editing/ }).isVisible()) { await p.getByRole('button', { name: /^Editing/ }).click(); await p.getByRole('menuitemradio', { name: /As a learner/ }).click(); await p.waitForTimeout(2000); }
    const b = await card();
    return sideBySide(a, b);
  },
  // T4: the A4 page on the left, the editor on the right.
  async t4() { await editor(); await paper(); return p.screenshot(); },
  // T5: the Recording editor with Flo's and Dan's tracks.
  async t5() { await go(`/media/recording/x?class=${demo.classId}&media=${demo.mediaId}`, 7000); return p.screenshot(); },
  // T6: the lesson assistant with the A2 request and its proposal, before anything changes.
  async t6() {
    const L = await p.evaluate(async () => { const m = await import('/test/public-shots-lesson.js'); return { reply: m.ADAPT_REPLY, ask: m.ADAPT_REQUEST }; });
    await p.evaluate((r) => localStorage.setItem('mockLessonToolEdit', JSON.stringify(r)), L.reply);
    await editor(); await task(0);
    await p.locator('.lesson-support-tools > summary, .lf-ai-tools > summary').first().click();
    await p.getByRole('button', { name: 'Edit with AI' }).first().click();
    await p.getByRole('textbox').filter({ hasText: '' }).last().fill(L.ask);
    await p.waitForTimeout(400);
    await p.getByRole('button', { name: 'Preview changes' }).click();
    await p.waitForTimeout(3000);
    return p.screenshot();
  },
  // D1: the Resource Hub before and after searching for “opinions”.
  async 'd1-before'() { await go('/resource-hub', 2500); return p.screenshot(); },
  async 'd1-after'() { await go('/resource-hub?q=opinions', 3000, p, '.hb-found'); await p.mouse.move(720, 899); await p.waitForTimeout(500); return p.screenshot(); },
  // D2: the task as written, then the assistant's simpler version (as T6).
  async 'd2-before'() { await editor(); await task(0); return p.screenshot(); },
  async 'd2-after'() { return shots.t6(); },
  // D3: teaching live, and the same task on paper.
  async 'd3-screen'() {
    await editor(); await task(0);
    await p.getByRole('button', { name: 'Teach live', exact: true }).click(); await p.getByRole('dialog', { name: 'Start teaching' }).getByRole('button', { name: 'Start teaching', exact: true }).click(); await p.locator('.live-panel').first().waitFor({ timeout: 40000 }); await p.waitForTimeout(2500);
    await p.mouse.move(720, 899); await p.waitForTimeout(800); await quiet();
    const png = await p.screenshot();
    await p.getByRole('button', { name: 'End the lesson' }).click().catch(() => {});
    return png;
  },
  async 'd3-paper'() { return shots['h1-paper'](); },
  // D4: a reflective journal page in Collab, before and after the teacher fills it in.
  async 'd4-before'() { return journal({}); },
  async 'd4-after'() { return journal(REFLECTION); },
  // D5: the lesson's class report, before anyone hands in and after.
  async 'd5-before'() { await report(); return p.screenshot(); },
  async 'd5-after'() {
    await p.evaluate(async ({ classId, itemId, taskIds }) => {
      const { collection, doc, getDocs, setDoc } = await import('/test/mock/firestore.ts');
      const db = {};
      const ls = (await getDocs(collection(db, 'classes', classId, 'learners'))).docs.map((d) => ({ id: d.id, ...d.data() }));
      const scores = [6, 5, 6, 4, 5, 3, 6, 5];
      for (const [i, l] of ls.entries()) for (const [n, taskId] of taskIds.entries()) {
        const total = n === 0 ? 6 : 4, score = n === 0 ? scores[i % scores.length] : Math.max(2, 4 - (i % 3));
        await setDoc(doc(db, 'classes', classId, 'answers', `${taskId}_${l.authUid}`), { learnerUid: l.authUid, learnerId: l.id, itemId, taskId, responses: { x: ['1'] }, checked: true, score, total, submittedAt: Date.now() - (i + 1) * 36e5 });
      }
    }, demo);
    await report(); return p.screenshot();
  },
  // Tour: R1 a class, R7 the Timetable, R8 a learner’s answers.
  async r1() { await go(`/class/${demo.classId}`, 2500, p, 'main :text("Expressing opinions")'); return p.screenshot(); },
  async r7() {
    await go('/timetable', 4000, p, '.ttb');
    // Another company's name has no place in our pictures.
    await p.addStyleTag({ content: '.ttb-gcal{display:none!important}' });
    return p.screenshot();
  },
  async r8() { await shots['d5-after'](); await p.getByRole('button', { name: 'One learner' }).click().catch(() => {}); await p.waitForTimeout(800); await p.getByRole('button', { name: 'Maya Patel' }).first().click(); await p.waitForTimeout(1500); await quiet(); return p.screenshot(); },
};

for (const [name, run] of Object.entries(shots)) {
  // Without names: only the pictures the site still shows.
  if (only.length ? !only.includes(name) : !existsSync(out + name + '.webp')) continue;
  try {
    const png = await Promise.race([run(), new Promise((_, no) => setTimeout(() => no(Error('timed out')), 150000))]).finally(() => p.setViewportSize({ width: 1440, height: 900 }));
    writeFileSync(raw + name + '.png', png);
    const width = name.endsWith('phone') ? 1170 : name.endsWith('paper') ? 1240 : 2880;
    writeFileSync(out + name + '.webp', await toWebp(png, width));
    console.log('saved', name);
  } catch (e) { console.log('FAILED', name, e.message.split('\n')[0]); }
}
await browser.close();
