// Screenshots of the real app for the Tour, For schools, AI and About pages: a school week made in the mock app
// from test/site-shots-data.js. Never fake HTML: every picture is the app.
// Start the mock app:  node node_modules/vite/bin/vite.js --config test/vite.config.ts --port 5197
// Then:  BASE=http://127.0.0.1:5197 node test/site-shots.mjs [classes|class|live|calendar|results|team|plan|admin|hub|balloon…]
// Each is saved to public/shots as site-<name>.webp (1440 × 900 at 2x), and as PNG in outputs/site-shots for review.
// Alt text and crops live in src/public/shots.ts.
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { demoReady } from './demo-ready.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:5197', NOW = '2027-03-10T09:40:00';
const root = new URL('..', import.meta.url).pathname, out = root + 'public/shots/', review = process.env.OUT || root + 'outputs/site-shots/';
mkdirSync(out, { recursive: true }); mkdirSync(review, { recursive: true });
const rest = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: 'light', reducedMotion: 'reduce' });
await ctx.clock.setSystemTime(new Date(NOW)); // an ordinary Wednesday in the spring term
const t = await ctx.newPage(); t.setDefaultTimeout(40000);
t.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300)));
await demoReady(t, BASE + '/dev.html?seed&as=teacher&colleagues');

const made = await t.evaluate(async () => {
  const D = await import('/test/site-shots-data.js'), f = await import('/test/mock/firestore.ts');
  const [{ createClass, getClass, addTopic }, { addLearners }, { createLessonFromImport }] = await Promise.all(['classes', 'learners', 'transfer'].map((n) => import(`/src/lib/${n}.ts`)));
  const at = (...x) => f.doc({}, ...x), list = async (...x) => (await f.getDocs(f.collection({}, ...x))).docs.map((d) => ({ id: d.id, ...d.data() })), now = Date.now();
  const demo = JSON.parse(localStorage.mockdemo);
  await f.updateDoc(at('classes', demo.classId), { status: 'archived' }); await f.deleteDoc(at('classes', 'c-b2evening'));
  const ids = {};
  const monday = new Date('2027-03-08T00:00:00').getTime(), on = ([day, hour]) => monday + (day * 24 + hour) * 36e5;
  const plan = (c, item, when) => f.updateDoc(at('classes', c, 'items', item), { schedule: { at: on(when) } });
  for (const [name, level, themeColor, learnerCount, lessons, next] of D.CLASSES) {
    ids[name] = await createClass('teacher1', { name, level, ages: 'adults', themeColor }); await f.updateDoc(at('classes', ids[name]), { learnerCount });
    for (const [n, title] of lessons.entries()) { const id = await createLessonFromImport(ids[name], null, title, D.LESSONS[n].tasks); if (n === lessons.length - 1) await plan(ids[name], id, next); }
  }
  const main = ids['B1 Adults'] = await createClass('teacher1', { name: 'B1 Adults', level: 'B1', ages: 'adults', themeColor: 'flame' });
  await addLearners(await getClass(main), Object.keys(D.SCORES));
  for (const id of Object.values(ids)) await f.setDoc(at('classes', id), { video: { url: 'mock:class?n=' + id, room: 'r-' + id } }, { merge: true });
  const topics = {}, items = [];
  for (const l of D.LESSONS) {
    const topic = (topics[l.topic] ??= await addTopic(main, l.topic, Object.keys(topics).length));
    const id = await createLessonFromImport(main, topic, l.title, l.tasks); await f.updateDoc(at('classes', main, 'items', id), { hidden: false });
    items.push({ id, title: l.title, task: (await list('classes', main, 'items', id, 'tasks'))[0] });
  }
  const learners = (await list('classes', main, 'learners')).sort((a, b) => a.displayName.localeCompare(b.displayName));
  for (const [n, it] of items.slice(0, 5).entries()) for (const [i, l] of learners.entries()) {
    const s = D.SCORES[l.displayName][n]; if (s === '-') continue;
    await f.setDoc(at('classes', main, 'answers', `${it.task.id}_${l.authUid}`), { learnerUid: l.authUid, learnerId: l.id, itemId: it.id, taskId: it.task.id, responses: { x: ['1'] }, checked: true, score: Number(s), total: 6, submittedAt: now - (30 - n * 6) * 864e5 - i * 6e4 });
  }
  await plan(main, items[4].id, [2, 18]);
  await f.setDoc(at('classes', main, 'items', items[3].id, 'tasks', items[3].task.id, 'private', 'notes'), { text: 'Say each phrase together first. Then ask: who would you agree with?', doc: null });
  for (const [i, [day, hour, mins, name]] of D.WEEK.entries()) {
    const meeting = name.startsWith('*');
    await f.setDoc(at('sessions', 'w' + i), { owner: 'teacher1', ownerName: 'Arda', kind: meeting ? 'meeting' : 'class', title: name.replace('*', ''), classId: meeting ? null : ids[name], itemId: name === 'B1 Adults' ? items[day ? 4 : 3].id : null, start: on([day, hour]), mins, weeks: 1, live: null, at: 1, online: true });
  }
  return { main, ids, items: items.map((x) => ({ id: x.id, task: x.task.id, content: x.task.content })), learners: learners.map((l) => ({ id: l.id, uid: l.authUid, name: l.displayName })) };
});
console.log('seeded');

const HIDE = '.dock-bar,.dock-wins,.feature-discovery,.fd-tip,.pml-pop,.ttb-gcal{display:none!important}*{caret-color:transparent!important}';
const go = async (path, wait = 2500) => { await t.goto(BASE + path); await t.waitForFunction(() => !document.querySelector('.loader') && !document.body.textContent.includes('One moment')).catch(() => {}); await rest(wait); };
async function save(name, clip) {
  await t.addStyleTag({ content: HIDE }); await t.mouse.move(720, 899); await rest(600);
  const png = await t.screenshot(clip ? { clip } : {}), page = await ctx.newPage();
  const webp = await page.evaluate(async (b64) => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', 0.84).split(',')[1]; }, png.toString('base64'));
  await page.close(); writeFileSync(`${out}site-${name}.webp`, Buffer.from(webp, 'base64')); writeFileSync(`${review}${name}.png`, png); console.log('saved', name);
}
const JOBS = {
  async classes() { await go('/classes'); await save('classes'); },
  async class() { await go('/class/' + made.main); await save('class'); },
  async results() { await go(`/class/${made.main}?tab=reports`, 3500); await save('results'); },
  async calendar() { await go('/timetable', 4000); await save('calendar'); },
  async live() {
    await t.evaluate(async ({ main, items, learners }) => {
      const f = await import('/test/mock/firestore.ts'), D = await import('/test/site-shots-data.js'), it = items[3], now = Date.now(), gaps = [];
      JSON.stringify(it.content, (k, v) => { if (v?.type === 'gap') gaps.push(v.attrs); return v; });
      for (const [i, l] of learners.entries()) {
        const said = D.LIVE[l.name], done = said.length === 6, right = D.LIVE['Ana Souza'];
        await f.setDoc(f.doc({}, 'classes', main, 'answers', `${it.task}_${l.uid}`), { learnerUid: l.uid, learnerId: l.id, itemId: it.id, taskId: it.task, responses: Object.fromEntries(said.map((w, n) => [gaps[n].id, w])), checked: done, ...(done ? { score: said.filter((w, n) => w === right[n]).length, total: 6, submittedAt: now - (i + 1) * 4e4 } : {}) });
      }
      for (const l of learners) await f.setDoc(f.doc({}, 'classes', main, 'presence', l.uid), { name: l.name, learnerId: l.id, itemId: items[3].id, taskId: items[3].task, at: f.Timestamp.fromMillis(Date.now() + 72e5) });
    }, made);
    await go(`/class/${made.main}/lesson/${made.items[3].id}`, 3000);
    await t.getByRole('button', { name: 'Teach live', exact: true }).click(); await t.getByRole('dialog', { name: 'Start teaching' }).getByRole('button', { name: 'Start without video' }).click(); await t.locator('.live-panel').first().waitFor(); await ctx.clock.setSystemTime(new Date(new Date(NOW).getTime() + 8 * 6e4)); await t.reload(); await t.locator('.live-panel').first().waitFor(); await rest(3500); await save('live');
  },
  async team() {
    await t.evaluate(async () => {
      const f = await import('/test/mock/firestore.ts'), D = await import('/test/site-shots-data.js'), me = 'teacher1', now = Date.now(), say = (x) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: x }] }] });
      await f.setDoc(f.doc({}, 'teacherProfiles', me), { org: 'o1', fields: { about: 'I teach adults and run our team meetings.', teaching: '10 years', languages: 'English, Turkish' } });
      for (const [who, name, lines] of D.CHATS) {
        const id = 'dm_' + [me, who].sort().join('_'), last = lines.at(-1), names = { [me]: 'Arda', [who]: name };
        await f.setDoc(f.doc({}, 'chats', id), { kind: 'dm', title: '', members: [me, who], names, roles: { [me]: 'teacher', [who]: 'teacher' }, classId: null, createdBy: me, at: now - 9e8, lastAt: now - last[2] * 6e4, last: { id: id + (lines.length - 1), text: last[1], name: names[last[0]], by: last[0], mentions: [] }, seen: { [me]: who === 't-lena' ? now - 3e6 : now } });
        for (const [n, [by, text, ago]] of lines.entries()) await f.setDoc(f.doc({}, 'chats', id, 'msgs', id + n), { by, name: names[by], role: 'teacher', at: now - ago * 6e4, text, content: say(text), blocks: 0, mentions: [], key: {} });
      }
    });
    await go('/people', 3000); await save('team'); },
  async plan() {
    const id = await t.evaluate(async (title) => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc', title), 'B1 Adults: spring term');
    await t.evaluate(async (id) => {
      const D = await import('/test/site-shots-data.js'), f = await import('/test/mock/firestore.ts'), db = await import('/test/mock/database.ts'), { collabRef } = await import('/src/collab/provider.ts');
      const ref = f.doc({}, 'sharedDocs', id), key = (await f.getDoc(ref)).data().docKey, now = Date.now();
      await f.updateDoc(ref, { members: { 't-lena': { role: 'edit', name: 'Lena Park' }, 't-kofi': { role: 'edit', name: 'Kofi Mensah' } }, memberIds: ['t-lena', 't-kofi'] });
      const { colorOf } = await import('/src/collab/people.ts');
      const say = ({ uid, name, text, ago, quote }) => ({ uid, name, text, color: colorOf(uid), at: now - ago * 6e4, ...(quote ? { quote } : {}) });
      for (const [c, x] of Object.entries(D.PLAN.threads)) await db.set(collabRef(key, 'c/' + c), { ...say(x), ...(x.r ? { r: { r1: say(x.r) } } : {}) });
    }, id);
    await go('/doc/' + id, 2500); await t.waitForFunction(() => document.querySelector('.ProseMirror')?.editor);
    await t.evaluate(async () => { const D = await import('/test/site-shots-data.js'), e = document.querySelector('.ProseMirror').editor; e.view.dom.spellcheck = false; e.commands.setContent(D.PLAN.content); e.commands.blur(); }); await rest(2000);
    // Lena has it open too.
    const lena = await ctx.newPage(); await lena.goto(BASE + '/dev.html?as=teacher'); await lena.waitForFunction(() => window.__mockDone); await lena.evaluate(() => { localStorage.mockauth = JSON.stringify({ ...JSON.parse(localStorage.mockauth), 't-lena': { uid: 't-lena', email: 'lena@harbour.example', displayName: 'Lena Park', password: 'x' } }); sessionStorage.setItem('mockuid', 't-lena'); }); await lena.goto(BASE + '/doc/' + id); await lena.locator('.ProseMirror').first().waitFor(); await rest(1500);
    await t.bringToFront(); await t.getByRole('tab', { name: /^Comments/ }).click(); await rest(1500); await save('plan');
  },
  async admin() {
    await t.evaluate(async () => { const f = await import('/test/mock/firestore.ts'), now = Date.now(); await f.updateDoc(f.doc({}, 'orgs', 'o1'), { adminEmails: ['teacher@example.com', 'lena@harbour.example'] }); await f.setDoc(f.doc({}, 'orgInvites', 'i1'), { org: 'o1', orgName: 'Harbour School', email: 'nadia@harbour.example', name: 'Nadia Karim', by: 'teacher1', byName: 'Arda', at: now - 864e5, status: 'pending', mailed: now - 864e5 });
      const D = await import('/test/site-shots-data.js');
      for (const [id, [classes, learners, mb]] of Object.entries(D.TEACHERS)) { await f.setDoc(f.doc({}, 'accounts', id), { org: 'o1', usedBytes: mb * 1024 ** 2 }, { merge: true }); for (let n = 0; n < classes; n++) await f.setDoc(f.doc({}, 'classes', id + n), { teacherId: id, teacherName: '', name: 'Class ' + (n + 1), level: ['A2', 'B1', 'B2'][n % 3], themeColor: 'teal', classCode: 'HS' + n + '-1' + n, status: 'active', org: 'o1', learnerCount: Math.floor(learners / classes) + (n < learners % classes ? 1 : 0), createdAt: f.Timestamp.fromMillis(now - 9e9) }); }
      for (const [k, v] of Object.entries(JSON.parse(localStorage.mockfs))) if (/^classes\/[^/]+$/.test(k) && v.teacherId === 'teacher1' && !v.org) await f.updateDoc(f.doc({}, k), { org: 'o1' });
      await f.setDoc(f.doc({}, 'accounts', 'teacher1'), { org: 'o1', usedBytes: 388 * 1024 ** 2 }, { merge: true });
    });
    await go('/org-admin', 3000); await save('admin'); await go('/org-admin?tab=teachers', 3000); await save('admin-teachers');
  },
  // The worksheets prepared for the Hub (resource-hub/prepared), published in the mock app as a super admin does.
  async hub() {
    const files = readdirSync(root + 'resource-hub/prepared').sort().map((n) => readFileSync(root + 'resource-hub/prepared/' + n, 'utf8'));
    await t.evaluate(async (files) => {
      const [{ parsePreparedLesson, loadPreparedLesson }, { publishFromLesson }] = await Promise.all(['preparedLesson.ts', 'hubLessonLink.ts'].map((n) => import('/src/resourceHub/' + n)));
      for (const x of files) { const draft = await loadPreparedLesson(parsePreparedLesson(x), { uid: 'teacher1', name: 'Arda' }); await publishFromLesson(draft, draft.revision, 'teacher1'); }
    }, files);
    await go('/resource-hub', 5000); await save('hub');
  },
  async balloon() {
    await t.setViewportSize({ width: 1200, height: 900 });
    await t.goto(`${BASE}/test/minigames.html?game=balloon&fill=1&time=0&words=${encodeURIComponent('station:Trains stop here.|platform:You wait for your train here.|ticket:You need one to travel.|luggage:Your bags and suitcases|timetable:It tells you when trains leave.|carriage:You sit in this part of the train.')}`);
    await t.getByRole('button', { name: 'Play', exact: true }).click(); await t.locator('.mini.is-on').waitFor(); await rest(3500);
    for (let i = 0; i < 3; i++) { await save('balloon' + (i || ''), { x: 0, y: 0, width: 1200, height: 900 }); await rest(700); }
    await t.setViewportSize({ width: 1440, height: 900 });
  },
};
for (const j of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(JOBS)) await JOBS[j]().catch((e) => console.log('FAILED', j, e.message.split('\n')[0]));
await browser.close();
