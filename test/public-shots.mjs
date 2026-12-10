// Screenshots of the real app for the public pages (spec D1–D3): one B1 adult lesson, "Expressing
// opinions" (test/public-shots-lesson.js), in the mock app. Never fake HTML: every picture is the app.
// Start the mock app:  node node_modules/vite/bin/vite.js --config test/vite.config.ts --port 5197
// Then:  BASE=http://127.0.0.1:5197 node test/public-shots.mjs [names…]
// PNGs go to outputs/public-shots for review; each is also saved to public/shots as WebP.
// Laptop shots are 1440 × 900 at 2x; phone shots 390 × 797 (the screen under the status bar) at 3x;
// paper shots are one A4 page. Alt text for each lives in src/public/shots.ts.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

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
console.log('seeded', demo);

const quiet = async (page = p) => {
  await page.addStyleTag({ content: '.dock-bar,.dock-wins,.feature-discovery,.fd-tip,.pml-pop{display:none!important} *{caret-color:transparent!important}' });
  await page.waitForTimeout(500);
};
const go = async (path, wait = 2500, page = p) => {
  await page.goto(BASE + path);
  await page.waitForFunction(() => !document.querySelector('.loader') && !document.body.textContent.includes('One moment'), null, { timeout: 20000 }).catch(() => console.log('still loading', path));
  await page.waitForTimeout(wait);
  await quiet(page);
};
// The editor remembers Screen or Paper; every shot says which it wants.
const editor = async () => {
  await go(lessonUrl, 2000);
  const screen = p.getByRole('radio', { name: /^Screen/ });
  if ((await screen.getAttribute('aria-checked')) !== 'true') { await screen.click(); await p.waitForTimeout(1500); }
  await p.locator('.frame-body .ProseMirror').first().waitFor();
};
const task = async (n) => { await p.locator('.task-list .task-row').nth(n).click(); await p.waitForTimeout(1500); };
const paper = async () => { await p.getByRole('radio', { name: /^Paper/ }).click(); await p.locator('.sh-sheet').first().waitFor(); await p.waitForTimeout(2000); };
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

const COACH_Q = 'My B1 class were quiet in the opinions board game today. What could I try next time?';
const talk = async () => { await go('/coach', 2000); await p.getByRole('link', { name: 'Talk', exact: true }).or(p.getByRole('button', { name: 'Talk', exact: true })).first().click(); const box = p.getByRole('textbox', { name: 'Message Teacher’s Companion' }); await box.fill(COACH_Q); await p.waitForTimeout(500); return box; };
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
  await q.goto(BASE + '/dev.html?as=Maya'); await q.waitForFunction(async () => !!window.__mockReady && (await window.__mockReady, sessionStorage.getItem('mockuid') !== 'teacher1'));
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
    await q.goto(BASE + '/dev.html?as=Maya'); await q.waitForFunction(async () => !!window.__mockReady && (await window.__mockReady, sessionStorage.getItem('mockuid') !== 'teacher1'));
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
    await p.evaluate(async (id) => { const { updateDoc, doc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, 'sharedDocs', id), { title: 'Expressing opinions: pronunciation' }); }, id);
    await go('/doc/' + id, 1500); await p.waitForFunction(() => document.querySelector('.ProseMirror')?.editor);
    await p.evaluate(() => {
      const ed = document.querySelector('.ProseMirror').editor;
      const big = { type: 'fontStyle', attrs: { pt: 36 } };
      const t = (text, ...marks) => ({ type: 'text', text, marks: [big, ...marks] });
      // The marks a teacher draws on the board (Cambridge UK): opinion /əˈpɪnjən/, idea /aɪˈdɪə/.
      // A dot over each stressed syllable; the ringed dot is the main stress of each thought group.
      const main = { type: 'sstress', attrs: { l: 'main', s: 'dot' } }, stress = { type: 'sstress', attrs: { l: 'strong', s: 'dot' } };
      const pause = { type: 'plink', attrs: { k: 'pause', s: 'under' } }; // the comma: a short pause between thought groups
      const schwa = { type: 'speechSound', attrs: { k: 'schwa', s: 'top' } }; // a weak vowel, said /ə/
      const link = { type: 'plink', attrs: { k: 'link', s: 'under' } }; // consonant to vowel, in place of the space
      ed.commands.setContent({ type: 'doc', content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Giving your opinion' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Listen and repeat. Notice the stress, the weak sounds and the linking.' }] },
        // In my o·PIN·ion, | it’s‿a GOOD‿i·DE·a: /ə/ in the first and last syllables of opinion and in a.
        { type: 'paragraph', content: [t('In my '), t('o', schwa), t('pin', main), t('i'), t('o', schwa), t('n,'), pause, t('it’s'), link, t('a', schwa), t(' '), t('good', stress), link, t('i'), t('de', main), t('a.')] },
        { type: 'paragraph', content: [{ type: 'text', text: 'opinion ' }, { type: 'ipa', attrs: { text: 'əˈpɪnjən', accent: 'RP' } }, { type: 'text', text: '    idea ' }, { type: 'ipa', attrs: { text: 'aɪˈdɪə', accent: 'RP' } }] },
      ] });
      ed.commands.blur();
    });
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
  async t5() { await go(`/studio/sound/x?class=${demo.classId}&media=${demo.mediaId}`, 7000); return p.screenshot(); },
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
  async 'd1-after'() { await go('/resource-hub', 2500); await p.getByRole('searchbox', { name: 'Search activities' }).fill('opinions'); await p.waitForTimeout(1500); await quiet(); return p.screenshot(); },
  // D2: the task as written, then the assistant's simpler version (as T6).
  async 'd2-before'() { await editor(); await task(0); return p.screenshot(); },
  async 'd2-after'() { return shots.t6(); },
  // D3: teaching live, and the same task on paper.
  async 'd3-screen'() {
    await editor(); await task(0);
    await p.getByRole('button', { name: /^Editing/ }).click();
    await p.getByRole('switch', { name: 'Start teaching' }).click(); await p.waitForTimeout(2500);
    await p.keyboard.press('Escape'); await p.mouse.move(700, 880); await p.waitForTimeout(800); await quiet();
    const png = await p.screenshot();
    await p.getByRole('button', { name: /^Live|^Teaching|^Editing/ }).first().click().catch(() => {});
    await p.getByRole('switch', { name: 'Finish teaching' }).click().catch(() => {});
    return png;
  },
  async 'd3-paper'() { return shots['h1-paper'](); },
  // D4: Teacher’s Companion, the question and then its reply.
  async 'd4-before'() { await talk(); await p.mouse.move(0, 890); return p.screenshot(); },
  async 'd4-after'() { const box = await talk(); await box.press('Enter'); await p.waitForTimeout(3000); await quiet(); await p.mouse.move(0, 890); return p.screenshot(); },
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
  // Tour: R1 a class, R3 Designer, R7 Rooms, R8 a learner’s answers.
  async r1() { await go(`/class/${demo.classId}`, 2500); return p.screenshot(); },
  async r3() { await go('/design', 2500); return p.screenshot(); },
  async r7() { await go('/rooms', 2500); return p.screenshot(); },
  async r8() { await shots['d5-after'](); await p.getByRole('button', { name: 'One learner' }).click().catch(() => {}); await p.waitForTimeout(800); await p.getByRole('button', { name: 'Maya Patel' }).first().click(); await p.waitForTimeout(1500); await quiet(); return p.screenshot(); },
};

for (const [name, run] of Object.entries(shots)) {
  if (only.length && !only.includes(name)) continue;
  try {
    const png = await Promise.race([run(), new Promise((_, no) => setTimeout(() => no(Error('timed out')), 90000))]).finally(() => p.setViewportSize({ width: 1440, height: 900 }));
    writeFileSync(raw + name + '.png', png);
    const width = name.endsWith('phone') ? 1170 : name.endsWith('paper') ? 1240 : 2880;
    writeFileSync(out + name + '.webp', await toWebp(png, width));
    console.log('saved', name);
  } catch (e) { console.log('FAILED', name, e.message.split('\n')[0]); }
}
await browser.close();
