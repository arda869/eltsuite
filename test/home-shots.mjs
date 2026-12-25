// Screenshots of the real app for the public home page: test/home-shots-lesson.js, made and played in the
// mock app with three learners. Never fake HTML: every picture is the app.
// Start the mock app:  node node_modules/vite/bin/vite.js --config test/vite.config.ts --port 5197
// Then:  BASE=http://127.0.0.1:5197 node test/home-shots.mjs [phone|path|ladders|make|tools|taboo|dominoes|cue|language|media|looks|ai|sheet1|sheet2|sheet3…]
// Each is saved to public/shots as WebP, and as PNG in outputs/home-shots for review. Some also have a
// short silent clip (MP4, needs ffmpeg) of the app doing something: a counter moving, gaps being filled in.
// The app's clock runs slowly while a clip is filmed, so the movement is smooth, and the clip plays at full speed. Windows are 1440 × 900
// at 2x, the phone 390 × 797 at 3x, pages A4. Alt text and crops live in src/public/homeShots.ts.
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { demoReady } from './demo-ready.mjs';
import { TASKS, seedDense } from './dense-lesson.mjs';
import { LESSON, LOOK, MORE, NOTES, PAIRS } from './home-shots-lesson.js';

const BASE = process.env.BASE || 'http://127.0.0.1:5197';
const root = new URL('..', import.meta.url).pathname, out = root + 'public/shots/', review = process.env.OUT || root + 'outputs/home-shots/';
mkdirSync(out, { recursive: true }); mkdirSync(review, { recursive: true });
const ALL = ['phone', 'path', 'ladders', 'make', 'tools', 'partners', 'taboo', 'dominoes', 'cue', 'language', 'media', 'looks', 'ai', 'sheet1', 'sheet2', 'sheet3'];
const jobs = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const rest = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch();
async function save(png, name, width) {
  const page = await browser.newPage();
  const data = await page.evaluate(async ({ b64, width }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = width; c.height = Math.round(img.height * width / img.width);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/webp', 0.84).split(',')[1];
  }, { b64: png.toString('base64'), width });
  await page.close();
  writeFileSync(out + name + '.webp', Buffer.from(data, 'base64')); writeFileSync(review + name + '.png', png); console.log('saved', name);
}
const quiet = (page) => page.addStyleTag({ content: '.dock-bar,.dock-wins,.feature-discovery,.fd-tip,.pml-pop{display:none!important}*{caret-color:transparent!important}' });
const snap = async (page, name, width = 2880) => { await quiet(page); await page.mouse.move(720, 899); await rest(500); await save(await page.screenshot(), name, width); };

// The page's clock, which film() can slow down: timers, dates and animation frames.
const clock = () => {
  const now = performance.now.bind(performance), date = Date.now, raf = window.requestAnimationFrame.bind(window), later = window.setTimeout.bind(window), every = window.setInterval.bind(window), Real = Date;
  let rate = 1, from = now(), at = from;
  const time = () => at + (now() - from) * rate, zero = date() - now();
  window.__rate = (r) => { at = time(); from = now(); rate = r; };
  performance.now = time; Date.now = () => Math.round(zero + time());
  window.Date = new Proxy(Real, { construct: (T, a) => (a.length ? new T(...a) : new T(Date.now())) });
  window.requestAnimationFrame = (f) => raf(() => f(time()));
  window.setTimeout = (f, ms = 0, ...a) => later(f, ms / rate, ...a);
  window.setInterval = (f, ms = 0, ...a) => every(f, ms / rate, ...a);
};
const RATE = 0.2;
/** Films the page while act runs, for this many of the clip's seconds. act's own rests are in clip time too. */
async function film(page, name, seconds, act, { width = 1920, rate = RATE } = {}) {
  await quiet(page);
  const cdp = await page.context().newCDPSession(page), frames = [], dir = review + name + '-frames/';
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: rate }); await page.evaluate((r) => window.__rate(r), rate);
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => { frames.push({ t: metadata.timestamp, data }); cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {}); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1 });
  const began = Date.now() / 1000, wait = (s) => rest((s * 1000) / rate);
  await act(wait);
  await rest(Math.max(0, (seconds / rate - (Date.now() / 1000 - began)) * 1000));
  await cdp.send('Page.stopScreencast'); await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 }); await page.evaluate(() => window.__rate(1)); await cdp.detach();
  const list = [], end = began + seconds / rate, kept = frames.filter((f) => f.t < end);
  kept.forEach((f, i) => {
    const file = `${dir}${String(i).padStart(4, '0')}.jpg`; writeFileSync(file, Buffer.from(f.data, 'base64'));
    list.push(`file '${file}'`, `duration ${Math.max(0.001, ((kept[i + 1]?.t ?? end) - (i ? f.t : began)) * rate).toFixed(4)}`);
  });
  list.push(list.at(-2)); writeFileSync(dir + 'list.txt', list.join('\n'));
  // Never more than five seconds: a longer one plays a touch faster.
  const long = list.filter((l) => l.startsWith('duration')).reduce((n, l) => n + Number(l.slice(9)), 0), pace = Math.min(1, 4.8 / long).toFixed(4);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', dir + 'list.txt', '-an', '-vf', `setpts=${pace}*PTS,scale=${width}:-2:flags=lanczos,fps=30`, '-t', '4.9', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${out}${name}.mp4`]);
  console.log('filmed', name, kept.length, 'frames');
}

// A fresh app with this lesson in it, and a page for each learner.
async function start({ lesson, learners = [], phone }) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: 'light' });
  await ctx.addInitScript(clock);
  const t = await ctx.newPage();
  t.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300)));
  await t.goto(BASE + '/dev.html?seed&as=teacher');
  await t.waitForFunction(() => window.__mockDone && localStorage.getItem('mockdemo'), null, { timeout: 120000 }); await t.waitForLoadState('networkidle');
  const demo = await t.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  const ids = await t.evaluate(async ({ demo, lesson }) => {
    const f = await import('/test/mock/firestore.ts'), { addTask } = await import('/src/lib/tasks.ts');
    const at = `classes/${demo.classId}`, item = `${at}/items/${demo.itemId}`, store = JSON.parse(localStorage.getItem('mockfs'));
    for (const k of Object.keys(store)) if (k.startsWith(item + '/tasks/')) await f.deleteDoc(f.doc({}, k));
    await f.updateDoc(f.doc({}, at), { name: 'B1 Evening' }); await f.updateDoc(f.doc({}, item), { title: lesson.title });
    const who = Object.entries(store).filter(([k]) => k.startsWith(at + '/learners/')).map(([k, v]) => ({ id: k.split('/').pop(), name: String(v.displayName) }));
    const members = (...names) => names.map((n) => who.find((w) => w.name.startsWith(n)).id);
    await f.setDoc(f.doc({}, at + '/groupSets/threes'), { name: 'Groups of three', groups: [{ id: 'g1', name: 'Group 1', members: members('Mia', 'Leo', 'Sara') }, { id: 'g2', name: 'Group 2', members: members('Ken', 'Ana', 'Tom') }] });
    const made = [];
    for (const [n, x] of lesson.tasks.entries()) made.push(await addTask(demo.classId, demo.itemId, n, x.title, x));
    return made;
  }, { demo, lesson });
  const pages = {};
  for (const n of learners) {
    // The phone's page needs the window's storage, so it is the same browser, sharper.
    const p = await ctx.newPage();
    await p.goto(BASE + '/dev.html?as=' + n); await p.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1');
    if (n === phone) await p.setViewportSize({ width: 390, height: 797 });
    pages[n] = p;
  }
  await t.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`); await t.locator('.task-list .task-pick').first().waitFor(); await rest(2000);
  // A task's own row, not a learner's copy of it.
  const pick = async (n) => { await t.locator('.task-list .task-row:not(.copy-row) .task-pick').nth(n).click(); await rest(1500); };
  const teach = async () => {
    await t.locator('.mode-btn').click(); await t.getByRole('menuitemradio', { name: /Teaching/ }).click(); await t.getByRole('group', { name: 'Teaching tools' }).waitFor();
    await t.evaluate(async (c) => { const f = await import('/test/mock/firestore.ts'); await f.setDoc(f.doc({}, `classes/${c}/live/state`), { groupSetId: 'threes' }, { merge: true }); }, demo.classId);
  };
  // The teacher opens the activity, and each learner is on it.
  const play = async (n) => {
    // Everyone plays one game together.
    await t.evaluate(async ({ d, id }) => (await import('/src/lib/tasks.ts')).setTaskFlags(d.classId, d.itemId, id, { interaction: 'class' }), { d: demo, id: ids[n] });
    await pick(n);
    for (const p of Object.values(pages)) { await p.goto(`${BASE}/learn/${demo.itemId}?task=${ids[n]}`); await p.locator('[class*="ca-kind-"]').first().waitFor({ timeout: 25000 }); }
    await rest(1500);
  };
  return { ctx, t, demo, ids, pages, pick, teach, play };
}
// Rolls the die for whoever's turn it is, through the real service.
const roll = (page, base) => page.evaluate(async (base) => {
  const [{ runCommunicativeActivity }, { adminDb }] = await Promise.all([import('/functions/communicative/service.js'), import('/test/mock/quiz-admin.ts')]);
  const prefix = `classes/${base.classId}/activities/${base.taskId}_${base.activityId}/rooms/`;
  const [key, room] = Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k, v]) => k.startsWith(prefix) && !k.slice(prefix.length).includes('/') && v?.state);
  await runCommunicativeActivity(adminDb, { uid: 'teacher1', token: {} }, { ...base, op: 'command', roomId: key.slice(prefix.length), expectedSeq: room.state.seq, command: { type: 'roll', die: 0 } });
}, base);
const paper = async (t) => { await t.evaluate(() => { localStorage.setItem('ll.sheetView', '1'); window.dispatchEvent(new CustomEvent('elt:lesson-view', { detail: 'paper' })); }); await t.locator('.sh-sheet').first().waitFor(); await rest(2000); };
// The first printed page, whole.
const firstPage = async (t, name) => {
  await t.setViewportSize({ width: 1440, height: 2000 }); await rest(800);
  await t.getByRole('button', { name: 'Expand page' }).click(); await t.getByRole('radio', { name: 'Whole page' }).click(); await rest(2000); await quiet(t);
  await t.addStyleTag({ content: '.sh-add{visibility:hidden!important}' }); await t.mouse.move(2, 2); await rest(400);
  await save(await t.locator('.sh-sheet').first().screenshot(), name, 1240);
};

// The task's own card, from the top, on a learner's page.
const card = async (page, height = 482) => { const { x, y, width } = await page.locator('.task-frame').first().boundingBox(); return page.screenshot({ clip: { x, y, width, height } }); };

// A board game with counters on it, as Mia sees it. Snakes and ladders also has two more turns on film.
async function board(n, name) {
  const s = await start({ lesson: LESSON, learners: ['Mia', 'Leo', 'Sara'] });
  await s.teach(); await s.play(n);
  const next = () => roll(s.t, { classId: s.demo.classId, itemId: s.demo.itemId, taskId: s.ids[n], activityId: LESSON.tasks[n].content.content[0].attrs.id });
  for (let i = 0; i < 7; i++) { await next(); await rest(250); }
  await rest(2800); await snap(s.pages.Mia, 'home-' + name);
  if (name === 'ladders') await film(s.pages.Mia, 'home-ladders', 5, async (wait) => { await wait(0.3); await next(); await wait(2.3); await next(); });
}

const JOBS = {
  async phone() {
    const s = await start({ lesson: LESSON, learners: ['Leo'], phone: 'Leo' });
    const leo = s.pages.Leo, inputs = leo.locator('input.gap-input');
    await leo.goto(`${BASE}/learn/${s.demo.itemId}?task=${s.ids[0]}`); await inputs.first().waitFor(); await rest(1500);
    await film(leo, 'home-phone', 4.8, async (wait) => {
      await wait(0.4);
      for (const [n, w] of ['missed', 'moved', 'cooked'].entries()) { await inputs.nth(n).focus(); for (const c of w) { await leo.keyboard.type(c); await wait(0.11); } await wait(0.35); }
      await leo.evaluate(() => document.activeElement?.blur());
    }, { width: 780 });
    await snap(leo, 'home-phone', 780);
  },
  path: () => board(1, 'path'),
  ladders: () => board(3, 'ladders'),
  async make() {
    const s = await start({ lesson: LESSON });
    await s.pick(0); await paper(s.t); await snap(s.t, 'home-paper-view'); await firstPage(s.t, 'home-page');
  },
  async tools() {
    const s = await start({ lesson: MORE, learners: ['Mia'] }), mia = s.pages.Mia;
    // Its tip for the teacher is left out: the picture is of the timeline.
    await s.pick(3); await s.t.getByText('Click a mark to label it').evaluateAll((all) => all.forEach((e) => { e.style.visibility = 'hidden'; })); await snap(s.t, 'home-timeline');
    await mia.setViewportSize({ width: 700, height: 900 }); await mia.goto(`${BASE}/learn/${s.demo.itemId}?task=${s.ids[4]}`); await mia.locator('.task-frame input.gap-input').first().waitFor(); await rest(1500); await quiet(mia);
    await save(await card(mia), 'home-questions', 1240);
  },
  // Learner A's page and Learner B's, side by side.
  async partners() {
    const s = await start({ lesson: LESSON, learners: ['Mia'] }), mia = s.pages.Mia, two = [];
    await mia.setViewportSize({ width: 660, height: 900 });
    for (const n of [4, 5]) { await mia.goto(`${BASE}/learn/${s.demo.itemId}?task=${s.ids[n]}`); await mia.locator('.task-frame input.gap-input').first().waitFor(); await rest(1500); await quiet(mia); two.push(await card(mia, 430)); }
    const p = await s.ctx.newPage(); await p.setViewportSize({ width: 1000, height: 720 });
    await p.setContent(`<body style="margin:0;background:#f7f7f6">${two.map((b, i) => `<img src="data:image/png;base64,${b.toString('base64')}" style="position:absolute;width:620px;border-radius:14px;box-shadow:0 10px 34px -12px rgba(0,0,0,.35);left:${i ? 356 : 24}px;top:${i ? 266 : 24}px">`).join('')}`); await rest(600);
    await save(await p.screenshot(), 'home-partners', 2000);
  },
  async taboo() {
    const s = await start({ lesson: MORE, learners: ['Mia', 'Leo', 'Sara'] }), mia = s.pages.Mia; await s.teach();
    await s.play(0); await rest(1500); await snap(mia, 'home-taboo');
    await film(mia, 'home-taboo', 4.6, async (wait) => { for (let i = 0; i < 2; i++) { await wait(1.3); await mia.getByRole('button', { name: 'Got it' }).click(); } });
  },
  async dominoes() {
    const s = await start({ lesson: MORE, learners: ['Mia', 'Leo', 'Sara'] }), mia = s.pages.Mia; await s.teach();
    // Dominoes: two tiles dragged from the tray to the end they match.
    await s.play(1); await rest(1500);
    await film(mia, 'home-dominoes', 4.8, async (wait) => {
      for (let i = 0; i < 2; i++) {
        await wait(0.3);
        const go = await mia.evaluate((pairs) => {
          const halves = (t) => [...t.querySelectorAll('.dm-half')].map((h) => h.textContent.trim()), mid = (e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
          const line = [...document.querySelectorAll('.dm-felt .dm-tile')];
          if (!line.length) return { from: mid(document.querySelector('.dm-tray .dm-tile')), to: mid(document.querySelector('.dm-felt .dm-end')) };
          const last = halves(line.at(-1))[1], first = halves(line[0])[0];
          for (const t of document.querySelectorAll('.dm-tray .dm-tile')) {
            const [a, b] = halves(t);
            if (pairs[last] === a) return { from: mid(t), to: mid(document.querySelectorAll('.dm-felt .dm-end')[1]) };
            if (pairs[b] === first) return { from: mid(t), to: mid(document.querySelectorAll('.dm-felt .dm-end')[0]) };
          }
          return null;
        }, PAIRS);
        if (!go) throw Error('no tile fits');
        const [x, y] = go.from, [X, Y] = go.to, steps = 24;
        await mia.mouse.move(x, y); await mia.mouse.down();
        for (let k = 1; k <= steps; k++) { const f = 0.5 - Math.cos((Math.PI * k) / steps) / 2; await mia.mouse.move(x + (X - x) * f, y + (Y - y) * f - Math.sin(Math.PI * f) * 18); await wait(0.03); }
        await mia.mouse.up(); await wait(0.9);
      }
    });
    await snap(mia, 'home-dominoes');
  },
  async cue() {
    const s = await start({ lesson: MORE, learners: ['Mia', 'Leo', 'Sara'] }), mia = s.pages.Mia; await s.teach();
    // A cue card is mostly words, so it is taken in a narrow window, where its lines are short: 560 × 420 of it.
    await mia.setViewportSize({ width: 560, height: 1200 }); await s.play(2); await rest(1500); await quiet(mia); await mia.mouse.move(2, 2);
    const box = await mia.getByText('Only you can see this').first().boundingBox();
    await save(await mia.screenshot({ clip: { x: 0, y: box.y - 24, width: 560, height: 420 } }), 'home-cue', 1120);
  },
  async language() {
    const { t } = await start({ lesson: LESSON });
    await t.goto(BASE + '/collab'); await t.getByRole('button', { name: '+ New document' }).or(t.getByRole('button', { name: /New document|Blank document/ })).first().click(); await rest(1800);
    const id = await t.evaluate(async (title) => {
      const id = Object.keys(JSON.parse(localStorage.mockfs)).filter((k) => /^sharedDocs\/[^/]+$/.test(k)).pop().split('/')[1], f = await import('/test/mock/firestore.ts');
      await f.updateDoc(f.doc({}, 'sharedDocs', id), { title }); return id;
    }, NOTES.title);
    await t.goto(BASE + '/doc/' + id); await t.waitForFunction(() => document.querySelector('.ProseMirror')?.editor); await rest(1200);
    await t.evaluate((c) => { const e = document.querySelector('.ProseMirror').editor; e.commands.setContent(c); e.commands.blur(); }, NOTES.content); await rest(1200);
    // The marks go on one at a time, as a teacher adds them: the grammar, then the link, the schwa and the tone.
    const steps = [(m) => m.type === 'glabel' && m.attrs.text === 'Adj', (m) => m.type === 'glabel', (m) => m.type === 'plink', (m) => m.type === 'speechSound', (m) => m.type === 'inton'], total = steps.length;
    const upTo = (n) => {
      const on = (m) => { const at = steps.findIndex((f) => f(m)); return at < 0 || at < n; };
      const walk = (x) => ({ ...(x.type === 'plink' && !on(x) ? { type: 'text', text: ' ', marks: x.marks ?? [NOTES.big] } : x), ...(x.marks ? { marks: x.marks.filter(on) } : {}), ...(x.content ? { content: x.content.map(walk) } : {}) });
      return walk(NOTES.content);
    };
    await t.locator('button[aria-label*="tabs" i]').first().click().catch(() => {}); await rest(700);
    const show = (n) => t.evaluate((c) => { const e = document.querySelector('.ProseMirror').editor; e.commands.setContent(c); e.commands.blur(); }, upTo(n));
    await t.mouse.move(720, 4); await show(0); await rest(800);
    await film(t, 'home-language', 4.8, async (wait) => { await wait(0.5); for (let n = 1; n <= total; n++) { await show(n); await wait(0.7); } });
    await snap(t, 'home-language');
  },
  async media() {
    const { t } = await start({ lesson: LESSON });
    const demo = await t.evaluate(async () => (await import('/test/public-shots-seed.ts')).seedPublicShots());
    await t.goto(`${BASE}/media/recording/x?class=${demo.classId}&media=${demo.mediaId}`); await rest(7000); await snap(t, 'home-recording');
    // The sound keeps its own time, so this one is filmed at full speed.
    await film(t, 'home-recording', 5, async (wait) => { await wait(0.3); await t.getByRole('button', { name: 'Play', exact: true }).click(); }, { rate: 1 });
  },
  // One short task in each class's look, as Mia sees it. All three pictures are cut to the same size.
  async looks() {
    const ctx = await browser.newContext({ viewport: { width: 600, height: 900 }, deviceScaleFactor: 2, colorScheme: 'light', reducedMotion: 'reduce' }), t = await ctx.newPage(), m = await ctx.newPage();
    const demo = await demoReady(t, BASE + '/dev.html?seed&as=teacher');
    for (const [style, name] of [['adult', 'everyday'], ['exam', 'exam'], ['young', 'young']]) {
      const all = TASKS.splice(0, TASKS.length, LOOK);
      const id = await seedDense(t, demo, { style }); TASKS.splice(0, TASKS.length, ...all);
      if (style === 'adult') { await m.goto(BASE + '/dev.html?as=Mia'); await m.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1'); await m.waitForLoadState('networkidle'); }
      await m.goto(`${BASE}/learn/${id}?task=${LOOK.id}`); await m.locator('.task-frame .task-title').waitFor(); await quiet(m); await m.evaluate(() => document.fonts.ready); await m.mouse.move(2, 2); await rest(1500);
      const { x, y } = await m.locator('.task-frame').first().boundingBox();
      await save(await m.screenshot({ clip: { x, y, width: 582, height: 470 } }), 'home-' + name, 1164);
    }
  },
  // Making a task with AI: the stand-in plays a job through the server's own code (test/mock/live.ts).
  async ai() {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: 'light' }), t = await ctx.newPage();
    await demoReady(t, BASE + '/dev.html?seed&as=teacher');
    await t.evaluate(async () => {
      const { doc, setDoc } = await import('/test/mock/firestore.ts');
      await setDoc(doc({}, 'aiPilot', 'teacher1'), { enabled: true });
      await setDoc(doc({}, 'sharedDocs', 'live-file'), { owner: 'teacher1', ownerName: 'Arda', title: 'Markets and food', kind: 'lesson', standaloneLesson: true, docKey: 'fixture-key', members: {}, memberIds: [] });
      await setDoc(doc({}, 'sharedDocs', 'live-file', 'tasks', 'first'), { order: 0, kind: 'task', title: 'Weekend stories', instructions: 'Complete it.', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Yesterday I went out.' }] }] } });
      localStorage.setItem('mockLive', 'auto'); localStorage.setItem('mockLiveSpeed', '1');
    });
    await t.goto(BASE + '/doc/live-file'); await t.locator('.lesson-file-shell').waitFor(); await rest(1500);
    await t.evaluate(() => window.dispatchEvent(new Event('elt:file-lesson-ai-next')));
    const box = t.getByRole('dialog', { name: 'Make a task with AI' });
    await box.getByRole('textbox').first().fill('A short reading about a night market.'); await box.getByRole('button', { name: 'Make the task' }).click(); await quiet(t); await t.mouse.move(720, 899);
    await t.locator('.ai-live ins').filter({ hasText: 'have a stall' }).first().waitFor({ timeout: 90000 }); await rest(1400);
    await save(await t.screenshot(), 'home-ai', 2880);
  },
};
// Worksheets prepared for the Resource Hub (resource-hub/prepared), as the Hub itself prints them.
for (const [i, file] of readdirSync(root + 'resource-hub/prepared').sort().entries()) JOBS['sheet' + (i + 1)] = async () => {
  const { ctx, t } = await start({ lesson: LESSON });
  const html = await t.evaluate(async (text) => {
    const [{ parsePreparedLesson, loadPreparedLesson }, { publishFromLesson }, { publishedResourceToActivity }, { learnerSheetHtml }, { collectionFor }] = await Promise.all(['preparedLesson.ts', 'hubLessonLink.ts', 'usePublishedHubResources.ts', 'ResourceLessonPdf.ts', 'catalog.ts'].map((f) => import('/src/resourceHub/' + f)));
    const draft = await loadPreparedLesson(parsePreparedLesson(text), { uid: 'teacher1', name: 'Arda' });
    const activity = publishedResourceToActivity((await publishFromLesson(draft, draft.revision, 'teacher1')).edition);
    return learnerSheetHtml(activity, collectionFor(activity.collectionId), 'cozy', true);
  }, readFileSync(root + 'resource-hub/prepared/' + file, 'utf8'));
  const p = await ctx.newPage(); await p.setViewportSize({ width: 1000, height: 1300 }); await p.goto(BASE + '/fonts/liberation/OFL.txt'); await p.setContent(html); // a page of our own address, without the app's styles
  await p.locator('.page').first().waitFor(); await p.waitForFunction(() => window.__laidOut, null, { timeout: 30000 }); await rest(1500);
  // What would you do? is played with its cards, so the picture is the page of them.
  const pages = p.locator('.page'), cards = i ? 0 : await pages.evaluateAll((all) => Math.max(0, all.findIndex((x) => /Card 1/i.test(x.textContent))));
  await save(await pages.nth(cards).screenshot(), 'home-sheet' + (i + 1), 1240);
};

for (const j of jobs) await JOBS[j]();
await browser.close();
