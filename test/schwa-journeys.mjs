// Schwa: every written “Show me” walked in the practice app, asking, a tip, Not now, and when it is quiet.
import { fillNewClass } from './make-class.mjs';
import { ANSWERS } from '../functions/schwa/answers.js';
import { KNOWN } from '../functions/schwa/known.js';
import { PDFDocument } from 'pdf-lib';
import { device } from './phone-teacher.mjs';

const say = (p) => p.locator('.sw-line .sw-says').innerText({ timeout: 5000 }).catch(() => '');
const state = (p) => p.evaluate(async () => (await import('/src/schwa/store.ts')).schwa().now.mode);
const start = (p, steps, title) => p.evaluate(async ([steps, title]) => (await import('/src/schwa/store.ts')).setSchwa({ now: { mode: 'show', title, steps, about: {} } }), [steps, title]);
const wait = async (p, ok, ms, every = 120) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await ok(); if (v) return v; await p.waitForTimeout(every); } return null; };
/** What Schwa points at now: the middle of the ring, once it has stopped moving. */
const ring = (p) => p.evaluate(() => { const r = document.querySelector('.sw-ring'); if (!r || r.hidden) return null; const b = r.getBoundingClientRect(); return b.width > 10 ? { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width } : null; });
const still = (p, ms = 25_000) => wait(p, async () => { const a = await ring(p); if (!a) return null; await p.waitForTimeout(260); const b = await ring(p); return b && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 1 ? b : null; }, ms);

/** Follows one Show me as a teacher would, up to its last press, which is only checked: nothing is deleted or sent. */
export async function follow(p, steps, title) {
  await start(p, steps, title);
  const last = steps.filter((s) => !s.startsWith('@')).at(-1);
  // Only a place: it opens and that is all, or Schwa points at what to open there.
  if (!last) return (await wait(p, async () => (await ring(p)) || (await state(p)) === 'doze', 25_000)) ? '' : 'did not get to the place';
  for (let n = 0; n < 9; n++) {
    const at = await still(p), line = await say(p);
    if (!at) { if (!last && (await state(p)) === 'doze') return ''; return `pointed at nothing (${line || (await state(p))})`; }
    if (process.env.TALK > 1) console.log('   ', n, line, JSON.stringify(at));
    if (/can’t show the next step/.test(line)) return `lost: ${line}`;
    const [, i, of] = line.match(/(\d+) of (\d+)/) ?? [0, 1, 1];
    if (i === of) {
      // The page may still be settling (a bar filling as a file opens): it has a few seconds to be right.
      const want = last.replace(/ \| .*/, '').match(/^(item|button|menu|option|add):(.*)$/)?.[2], words = want?.split('|').map((w) => w.split('*')[0].replace(/…$/, '').trim().toLowerCase());
      let named = '';
      const right = await wait(p, async () => {
        named = await p.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y)?.closest('button, a, summary, [role=option], [role=menuitem], [role=menuitemradio], [role=tab], textarea, .task-row, .gap-node'); return e ? (e.getAttribute('aria-label') || e.innerText || e.tagName).replace(/\s+/g, ' ') : ''; }, (await ring(p)) ?? at);
        return !!named && (!words || words.some((w) => named.toLowerCase().includes(w)));
      }, 4000);
      if (!right) return named ? `points at “${named.slice(0, 60)}”, not ${want}` : 'the last step is covered or is not a control';
      return '';
    }
    // Pressed only while Schwa still points for this step. With nothing to point at, the page is opening: waiting for
    // something to press then would press the next step, and the last one ends the Show me.
    const press = async (else_) => { const to = (await still(p, 1000)) ?? else_; if (!to || (await say(p)) !== line) return; if (/Double-click/.test(line)) await p.mouse.dblclick(to.x, to.y); else await p.mouse.click(to.x, to.y); const word = line.match(/Type “(.*)”/)?.[1]; if (word) await p.keyboard.type(word); };
    await press(at);
    const on = (ms) => wait(p, async () => (await say(p)) !== line, ms);
    if (!(await on(6000))) { await press(); if (!(await on(20_000))) return `stuck at “${line}”`; }
  }
  return 'too many steps';
}
export async function rested(p) {
  await p.keyboard.press('Escape');
  await wait(p, async () => (await state(p)) === 'doze', 4000);
  for (let n = 0; n < 4 && (await p.locator('.wn-back, .ctx-menu, .menu, .ep-win').count()); n++) { await p.keyboard.press('Escape'); await p.waitForTimeout(150); }
}
export async function everyPlace(p, only) {
  const wrong = [];
  // AI is on for this teacher, and there is a PDF to open.
  await p.evaluate(async () => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'aiPilot', 'teacher1'), { enabled: true }); });
  if (ANSWERS.some((a) => a.show[0] === '@pdffile' && (!only || only.includes(a.id)))) {
    const pdf = await PDFDocument.create(); pdf.addPage([595, 842]).drawText('The weather in Oslo', { x: 60, y: 760 });
    const at = new URL(p.url()).origin; await p.goto(`${at}/pdf`);
    await p.getByLabel('Upload a PDF', { exact: true }).last().setInputFiles({ name: 'Weather.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) });
    await p.getByRole('menubar', { name: 'PDF menus' }).waitFor({ timeout: 60_000 }); await open(p, `${at}/`);
  }
  for (const a of ANSWERS) {
    if ((only && !only.includes(a.id)) || !a.show.length) continue;
    const at = Date.now(), why = await follow(p, a.show, a.q).catch((e) => String(e.message).slice(0, 200));
    if (why) wrong.push(`${a.id}: ${why}`);
    if (process.env.TALK) console.log(why ? 'NO ' : 'ok ', a.id, Date.now() - at, why);
    await rested(p);
  }
  if (wrong.length) throw Error(`Show me went wrong:\n${wrong.join('\n')}`);
}

// ------------------------------------------------------------------ journeys of test/smoke.mjs
const must = (ok, what) => { if (!ok) throw Error(what); };
const btn = (p) => p.locator('.sw-btn');
const win = (p) => p.getByRole('dialog', { name: 'Schwa', exact: true });
const line = (p) => p.getByRole('group', { name: 'A tip from Schwa' });
const kept = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('mockfs'))['users/teacher1'].schwa ?? {});
/** A visit that began a while ago, with nothing said yet. */
const settled = (p) => p.evaluate(() => { sessionStorage.setItem('ll.schwa.since', '1'); sessionStorage.removeItem('ll.startGuide'); const fs = JSON.parse(localStorage.getItem('mockfs')); fs['users/teacher1'] = { ...fs['users/teacher1'], schwa: {} }; localStorage.setItem('mockfs', JSON.stringify(fs)); });
const open = async (p, url) => { await p.goto(url); await btn(p).waitFor({ timeout: 60_000 }); };
const ask = async (p, q) => { await win(p).getByRole('textbox').fill(q); await p.keyboard.press('Enter'); await wait(p, async () => (await win(p).innerText()).includes(q), 4000); };

async function asks({ p }, BASE, { axe }) {
  await open(p, `${BASE}/my-files`);
  await btn(p).focus(); await p.keyboard.press('Enter');
  await win(p).waitFor();
  must(await win(p).getByRole('textbox').evaluate((e) => e === document.activeElement), 'The box to ask in did not have the focus');
  // What it offers first is about the page: files here, tasks in a lesson.
  await win(p).getByRole('button', { name: 'How do I upload a file?' }).waitFor();
  await axe(p, 'Schwa’s window');
  const size = async () => { const b = await win(p).boundingBox(); return `${Math.round(b.width)}x${Math.round(b.height)}`; };
  const was = await size();
  await ask(p, 'where do i find deleted files');
  await win(p).getByText('Open My Files, then Recycle bin.').waitFor();
  must((await size()) === was, 'The window changed size');
  await axe(p, 'Schwa’s answer');
  // The two nearest questions are under the answer, when there is room.
  await win(p).getByRole('list', { name: 'Related questions' }).getByRole('button').first().waitFor();
  await ask(p, 'can I send the register to moodle');
  await wait(p, async () => /attendance/i.test(await win(p).innerText()), 6000) ?? must(false, 'The server’s choice of answer was not shown');
  await p.keyboard.press('Escape');
  await win(p).waitFor({ state: 'detached' });
  must(await btn(p).evaluate((e) => e === document.activeElement), 'Escape did not give the focus back');
  // Inside the screen on a narrow one, too.
  await p.setViewportSize({ width: 900, height: 620 });
  await btn(p).click(); await win(p).waitFor();
  const b = await win(p).boundingBox();
  must(b.x >= 0 && b.y >= 0 && b.x + b.width <= 900 && b.y + b.height <= 620, 'The window went off the screen');
  await p.keyboard.press('Escape');
  await p.setViewportSize({ width: 1300, height: 900 });
  // Show me: to the page, then the button; nothing is pressed for the teacher; Escape ends it.
  await open(p, `${BASE}/`);
  await btn(p).click(); await ask(p, 'where do i find deleted files');
  await win(p).getByRole('button', { name: 'Show me' }).click();
  const at = await still(p);
  must(at && new URL(p.url()).pathname === '/my-files', 'Show me did not go to My Files');
  must(/Press Recycle bin/.test(await say(p)), 'The line did not say what to press');
  must(await p.evaluate(({ x, y }) => /Recycle bin/.test(document.elementFromPoint(x, y).closest('a, button')?.innerText ?? ''), at), 'Schwa did not point at the Recycle bin, or covered it');
  await p.keyboard.press('Escape');
  await wait(p, async () => (await state(p)) === 'doze', 4000) ?? must(false, 'Escape did not end Show me');
  // Something that isn’t there is said, and nothing is pointed at.
  await start(p, ['@files', 'button:A button that is not here'], 'Nothing');
  await wait(p, async () => /can’t show the next step here/.test(await say(p)), 20_000) ?? must(false, 'A missing button was not explained');
  must(!(await ring(p)), 'Schwa pointed at nothing');
  await p.keyboard.press('Escape');
}

/** The owner's own question, then what the server answers: written words, a question that goes on, off, not sure, no connection. */
async function knows({ p, demo }, BASE, { axe }) {
  const sent = () => p.evaluate(() => JSON.parse(localStorage.getItem('mockSchwa') ?? 'null')), has = (words) => win(p).getByText(words).first().waitFor({ timeout: 8000 });
  await open(p, `${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
  await p.waitForTimeout(800); await btn(p).click();
  await ask(p, 'how do I add a timeline');
  await has('type “timeline” and choose Timeline.');
  must(!(await sent()), 'A question with a sure answer was sent');
  // “and on paper?” goes with the question before it, and nothing else does.
  await ask(p, 'and on paper?'); await has('A timeline prints the way learners see it on the screen.');
  must(JSON.stringify((await sent()).last) === JSON.stringify({ question: 'how do I add a timeline', ids: ['add:timeline'] }), `The question before was not sent: ${JSON.stringify(await sent())}`);
  await axe(p, 'An answer the server wrote');
  await ask(p, 'what is the capital of France'); await has('I only know ELT Suite');
  must((await win(p).locator('.sw-near').count()) === 3, 'No questions to ask in place of one about something else');
  await ask(p, 'explain present perfect'); await has('These may help:'); await win(p).getByRole('button', { name: /definition/i }).waitFor();
  // Words with no fact of ours behind them are never shown.
  await ask(p, 'can I change the colour of the gaps in the sky'); await has('I’m not sure about that yet.'); must(!/Paint panel/.test(await win(p).innerText()), 'A made-up answer was shown');
  await axe(p, 'Not sure');
  await win(p).getByRole('button', { name: 'How do I contact ELT Suite?' }).click(); await has('choose Contact us');
  await ask(p, 'no connection zebra'); await has('I couldn’t look that up.');
  // Closed and opened again, it has forgotten the last question.
  await p.keyboard.press('Escape'); await win(p).waitFor({ state: 'detached' }); await btn(p).click();
  await ask(p, 'and on paper?'); await has(/not sure/); must(!(await sent()).last, 'The last question was kept after the window closed');
  await ask(p, 'how do I add a timeline'); await win(p).getByRole('button', { name: 'Show me' }).click();
  const why = await follow(p, ['button:Add to task', 'type:timeline', 'add:Timeline'], 'timeline'); must(!why, `Show me for a timeline: ${why}`);
  await rested(p);
}
/** Every element: typed in the Add window, it is there to be pointed at. One window for all of them. */
async function everyElement({ p, demo }, BASE) {
  await open(p, `${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
  await p.getByRole('button', { name: 'Add to task', exact: true }).first().click(); const box = p.locator('.add-bar input'); await box.waitFor();
  const lost = [];
  for (const e of KNOWN.filter((e) => e.id.startsWith('add:') && e.show[0] === '@lesson')) {
    const [type, pick] = e.show.slice(-2);
    await box.fill(type.slice(5));
    const there = await wait(p, () => p.evaluate(async (step) => { const m = await import('/src/schwa/places.ts'); return !!m.find(m.readStep(step)); }, pick), 1500, 40);
    if (!there) lost.push(`${e.id}: ${type} ${pick}`);
  }
  must(!lost.length, `Typed in the Add window and not found:\n${lost.join('\n')}`);
}

/** Waits for a tip and says which it was. */
const tip = async (p, id, what) => {
  const got = await wait(p, async () => p.evaluate(async () => { const n = (await import('/src/schwa/store.ts')).schwa().now; return n.mode === 'tip' ? n.id : ''; }), 14_000);
  if (got !== id) throw Error(`${what}: ${got || 'no tip came'}`);
};
const signal = async (p, list, id) => { for (const h of list) await p.evaluate(async (h) => (await import('/src/schwa/store.ts')).notice(...h), h); await tip(p, id, `The tip “${id}”`); };
async function speaks({ p }, BASE, { axe }) {
  await settled(p); await open(p, `${BASE}/my-files`); await p.waitForTimeout(800);
  await p.evaluate(() => document.activeElement?.blur());
  await signal(p, Array(3).fill([['moved', { n: 1, to: 'f' }]]), 'several');
  must(await p.evaluate(() => document.activeElement === document.body), 'A tip took the focus');
  await line(p).waitFor();
  await axe(p, 'A tip from Schwa');
  const over = await p.evaluate(() => { const l = document.querySelector('.sw-line').getBoundingClientRect(); return [...document.querySelectorAll('header button, header a, header input')].filter((e) => !e.closest('.sw-spot')).some((e) => { const r = e.getBoundingClientRect(); return r.width && r.left < l.right && r.right > l.left && r.top < l.bottom && r.bottom > l.top; }) || l.left < 0; });
  must(!over, 'The tip covered something in the bar');
  await wait(p, async () => /You can move several files at once/.test(await p.locator('[role=status]').allInnerTexts().then((t) => t.join(' '))), 3000) ?? must(false, 'The tip was not read out');
  await line(p).getByRole('button', { name: 'Show me' }).click();
  must(await still(p), 'Show me on a tip pointed at nothing');
  must(/1 of 3/.test(await say(p)), 'The tip’s steps were not counted');
  await p.waitForTimeout(5600);
  must((await state(p)) === 'show', 'Show me ended by itself');
  await p.keyboard.press('Escape');
  // Nothing more for half an hour; then Not now, which is for good.
  await p.evaluate(async () => { (await import('/src/schwa/store.ts')).notice(['printed', { pages: 9, dense: false, plain: true }]); });
  await p.waitForTimeout(6500);
  must((await state(p)) === 'doze', 'A second tip came straight after the first');
  await settled(p); await open(p, `${BASE}/my-files`); await p.waitForTimeout(800);
  await signal(p, [[['printed', { pages: 9, dense: false, plain: true }]]], 'dense');
  await line(p).getByRole('button', { name: 'Not now' }).click();
  must((await state(p)) === 'doze', 'Not now did not put the tip away');
  await wait(p, async () => (await kept(p)).tips?.dense?.no, 3000) ?? must(false, 'Not now was not remembered');
  // Off in Settings: no tips, then no Schwa.
  await p.goto(`${BASE}/settings#set-schwa`);
  await p.getByRole('switch', { name: 'Speaks first' }).click();
  await wait(p, async () => (await kept(p)).first === false, 3000) ?? must(false, 'Speaks first was not saved');
  await p.getByRole('switch', { name: 'Schwa in the bar' }).click();
  await btn(p).waitFor({ state: 'detached', timeout: 5000 });
  await open2(p, `${BASE}/my-files`);
  must(!(await btn(p).count()), 'Schwa came back after it was put away');
  await p.goto(`${BASE}/settings#set-schwa`);
  await p.getByRole('switch', { name: 'Schwa in the bar' }).click(); await btn(p).waitFor();
}
const open2 = async (p, url) => { await p.goto(url); await p.getByRole('button', { name: /Messages/ }).first().waitFor({ timeout: 60_000 }); await p.waitForTimeout(800); };

async function silent({ p, ctx, demo }, BASE) {
  await p.setViewportSize({ width: 1366, height: 820 });
  await settled(p);
  const lesson = `${BASE}/class/${demo.classId}/lesson/${demo.itemId}`;
  await open(p, lesson); await p.waitForTimeout(800);
  // Typing: the tip waits, and comes when the typing stops.
  await p.evaluate(async () => { (await import('/src/schwa/store.ts')).notice(['printed', { pages: 9, dense: false, plain: true }], { path: location.pathname }); });
  for (let n = 0; n < 9; n++) { await p.keyboard.press('Shift'); await p.waitForTimeout(700); must((await state(p)) === 'doze', 'A tip came while keys were being pressed'); }
  await tip(p, 'dense', 'After the typing stopped');
  await p.keyboard.press('Escape');
  // Teaching live there is no Schwa at all.
  await p.goto(`${lesson}?teach=1`);
  await p.getByRole('button', { name: 'End the lesson' }).waitFor({ timeout: 30_000 });
  await wait(p, async () => !(await btn(p).count()), 8000) ?? must(false, 'Schwa was in the bar while teaching live');
  // Learners never see it.
  const l = await ctx.newPage();
  await l.goto(`${BASE}/dev.html?as=Mia`); await l.waitForFunction(() => !!window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1', null, { timeout: 60_000 });
  await l.goto(`${BASE}/`); await l.waitForTimeout(2500);
  must(!(await btn(l).count()), 'A learner saw Schwa'); await l.close();
}

/** On a phone: in the bar of the start pages, never the first to speak, and its answers in a sheet. */
async function onPhone(s, BASE, { axe }) {
  const { demo } = s, f = await device(s, 390, 844), sheet = f.locator('.sw-sheet'), cls = `${BASE}/class/${demo.classId}`;
  await open(f, cls); await settled(f); await open(f, cls); await f.waitForTimeout(800);
  await f.evaluate(async () => { for (let i = 0; i < 3; i++) (await import('/src/schwa/store.ts')).notice(['printed', { pages: 9, dense: false, plain: true }], ['moved', { n: 1, to: 'f' }]); }); await f.waitForTimeout(7000);
  must((await state(f)) === 'doze' && !(await line(f).count()), 'Schwa spoke first on a phone');
  const b = await btn(f).boundingBox(); must(b.width >= 43.5 && b.height >= 43.5, 'Schwa is too small for a finger');
  await btn(f).tap(); await sheet.getByText('Don’t stress. Ask me.').waitFor(); await axe(f, 'Schwa on a phone');
  const put = async (q) => { await sheet.getByRole('textbox').tap(); await f.keyboard.type(q); await f.keyboard.press('Enter'); };
  await put('How do I make a lesson?'); await sheet.getByRole('button', { name: 'Show me' }).waitFor(); await axe(f, 'Schwa’s answer on a phone');
  // Something only a computer has is said, with nothing to show.
  await put('How do I print a lesson?'); await sheet.getByText('These steps need a computer or a tablet.').waitFor(); must(!(await sheet.getByRole('button', { name: 'Show me' }).count()), 'A phone offered to show a menu it does not have');
  await f.evaluate(() => history.back()); await sheet.waitFor({ state: 'detached' }); must(f.url() === cls, 'Back left the page');
  // Every Show me it offers leads to a button that is there.
  const all = await f.evaluate(async () => { const { onPhone, PHONE_SHOWS } = await import('/src/schwa/phone.ts'), { ANSWERS } = await import('/functions/schwa/answers.js'); return ANSWERS.filter((a) => PHONE_SHOWS.has(a.id)).map((a) => ({ id: a.id, q: a.q, show: onPhone(a).show })); }), wrong = [];
  for (const a of all) { const why = await follow(f, a.show, a.q).catch((e) => String(e.message).slice(0, 200)); if (process.env.TALK) console.log(why ? 'NO ' : 'ok ', a.id, why); if (why) wrong.push(`${a.id}: ${why}`); await rested(f); for (let n = 0; n < 3 && (await f.locator('.pho-over, .ctx-menu').count()); n++) { await f.keyboard.press('Escape'); await f.waitForTimeout(250); } }
  must(!wrong.length, `Show me went wrong on a phone:\n${wrong.join('\n')}`);
  // Not in a lesson, not while teaching; and away when it is put away in Settings.
  const lesson = `${cls}/lesson/${demo.itemId}`; await f.goto(lesson); await f.locator('.pho-back').waitFor(); await f.waitForTimeout(1500); must(!(await btn(f).count()), 'Schwa was in a lesson on a phone');
  // A lesson started on a computer, opened on the phone.
  await f.evaluate(async ([c, itemId]) => { const { setLive } = await import('/src/lib/live.ts'); await setLive(c, { teaching: true, itemId, taskId: 'read', teacherUid: 'teacher1', teacherName: 'Arda' }); }, [demo.classId, demo.itemId]);
  await f.goto(`${lesson}?teach=1`); await f.getByRole('button', { name: 'End the lesson' }).waitFor(); must(!(await btn(f).count()), 'Schwa was there while teaching on a phone');
  await f.goto(`${BASE}/settings#set-schwa`); await btn(f).waitFor(); await f.getByRole('switch', { name: 'Schwa in the bar' }).tap(); await btn(f).waitFor({ state: 'detached', timeout: 5000 });
  await f.context().close();
}

/** The moments as they really happen, on the real screens. */
async function moments({ p, demo }, BASE) {
  await p.setViewportSize({ width: 1366, height: 820 });
  const lesson = `${BASE}/class/${demo.classId}/lesson/${demo.itemId}`;
  const fresh = async (url) => { await settled(p); await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('ll.schwa.')) localStorage.removeItem(k); }); await open(p, url); await p.waitForTimeout(1200); };
  // Two searches that find nothing, then closed.
  await fresh(`${BASE}/my-files`);
  await p.keyboard.press('Control+k'); await p.getByRole('dialog').getByRole('combobox').or(p.getByRole('dialog').getByRole('textbox')).first().waitFor(); await p.waitForTimeout(400);
  for (const w of ['zzqqxx', 'qqzzyyxx']) { await p.keyboard.type(w); await p.waitForTimeout(2600); for (let i = 0; i < 10; i++) await p.keyboard.press('Backspace'); await p.waitForTimeout(300); }
  await p.keyboard.press('Escape');
  await tip(p, 'ask', 'Two searches with nothing found');
  // Apply text formatting, grey, pressed twice.
  await fresh(lesson);
  await p.locator('.task-frame .ProseMirror, .ProseMirror').first().click();
  for (let i = 0; i < 2; i++) { await p.getByRole('menuitem', { name: 'Format', exact: true }).click(); const b = await p.getByRole('menuitem', { name: /^Apply text formatting/ }).boundingBox(); await p.mouse.click(b.x + 40, b.y + b.height / 2); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); }
  await tip(p, 'copy-look', 'Applying a look before one was copied');
  // The title, pressed in As a learner.
  await fresh(lesson);
  await p.locator('.as-learner-btn').click(); await p.waitForTimeout(800);
  for (let i = 0; i < 3; i++) { await p.locator('.task-instr, .frame-head, .task-title').first().click({ position: { x: 8, y: 8 } }); await p.waitForTimeout(250); }
  await tip(p, 'as-learner', 'Pressing the title as a learner');
  // One task, moved down and up from its menu four times.
  await fresh(lesson);
  for (const way of ['Move down', 'Move down', 'Move up', 'Move up']) { await p.locator('.task-row', { hasText: 'Talk about it' }).first().click({ button: 'right' }); await p.getByRole('menuitem', { name: new RegExp('^' + way) }).click(); await p.waitForTimeout(500); }
  await tip(p, 'drag-task', 'Moving a task a step at a time');
  // Learners added one at a time to a new class.
  await fresh(`${BASE}/classes`);
  await p.getByRole('button', { name: 'Make a class', exact: true }).first().click();
  await fillNewClass(p.locator('.wn-back'), 'New one');
  await p.locator('.wn-back .btn.primary, .wn-back button.is-primary, .wn-back [type=submit]').last().click();
  await wait(p, async () => /\/class\//.test(p.url()), 15_000);
  await p.getByRole('button', { name: /^Learners/ }).or(p.getByRole('tab', { name: /^Learners/ })).first().click();
  for (const n of ['Ada', 'Ben', 'Cal']) { await p.getByRole('button', { name: 'Add learners', exact: true }).first().click(); await p.locator('.wn-back textarea').fill(n); await p.locator('.wn-back').getByRole('button', { name: /^Add/ }).last().click(); await p.locator('.wn-back textarea').waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {}); for (let i = 0; i < 2 && (await p.locator('.wn-back').count()); i++) await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
  await tip(p, 'all-learners', 'Adding learners one at a time');
}
/** On a slow computer: while a page is still opening, Schwa waits, and points when the button comes, even after giving up. */
async function slowPage({ p }, BASE) {
  await open(p, `${BASE}/`);
  const put = (on) => p.evaluate((on) => { document.querySelector('.sw-late')?.remove(); if (on) document.body.append(Object.assign(document.createElement('button'), { className: 'sw-late', textContent: 'Late', style: 'position:fixed;left:300px;top:300px;z-index:9;width:90px;height:36px' })); }, on);
  const spot = await p.evaluateHandle(async () => { const s = await import('/src/schwa/store.ts'), was = s.schwa().spot; s.setSchwa({ spot: null, now: { mode: 'show', title: 'Late', steps: ['css:.sw-late | Press this.'], about: {} } }); return was; });
  await p.waitForTimeout(17_000);
  must((await say(p)) === 'Press this.', `A page still opening was given up: ${await say(p)}`);
  await put(true); must(await still(p, 4000), 'Schwa did not point at what came late');
  // The page is open and it isn't there: said so, until it is.
  await put(false); await p.evaluate(async (spot) => (await import('/src/schwa/store.ts')).setSchwa({ spot }), spot);
  must(await wait(p, async () => /can’t show the next step/.test(await say(p)), 17_000), 'Schwa did not say that it could not find it');
  await put(true); must(await still(p, 4000), 'Schwa did not point at it after giving up'); must((await say(p)) === 'Press this.', 'It still said that it could not find it');
  // Ended, then asked again at once: the window stays.
  await p.keyboard.press('Escape'); await p.evaluate(async () => (await import('/src/schwa/store.ts')).openSchwa()); await p.waitForTimeout(1800);
  must((await state(p)) === 'open', 'The window closed by itself after a Show me ended');
}
/** Every tip's Show me, from the page it is said on. */
export async function tipPlaces(p, BASE, demo) {
  const tips = await p.evaluate(async () => (await import('/src/schwa/tips.ts')).TIPS), wrong = [];
  const lesson = `${BASE}/class/${demo.classId}/lesson/${demo.itemId}`;
  // A session of the teacher's own, and three gaps with answers in the lesson's last task.
  await p.evaluate(async ({ classId }) => {
    const { doc, setDoc } = await import('/test/mock/firestore.ts'), start = new Date().setHours(10, 0, 0, 0);
    await setDoc(doc({}, 'sessions', 'sw'), { owner: 'teacher1', ownerName: 'Arda', kind: 'class', title: 'Demo class', classId, itemId: null, start, mins: 60, weeks: 1, online: false, live: null, at: 1 });
    const fs = JSON.parse(localStorage.getItem('mockfs')), gap = (id, w) => [{ type: 'gap', attrs: { id, answers: [w] } }, { type: 'text', text: ' and ' }];
    for (const v of Object.values(fs)) if (v?.title === 'Look back' && v.content) v.content = { type: 'doc', content: [{ type: 'paragraph', content: [...gap('sw1', 'go'), ...gap('sw2', 'see'), ...gap('sw3', 'do')] }] };
    localStorage.setItem('mockfs', JSON.stringify(fs));
  }, demo);
  const at = {
    'every-week': `${BASE}/timetable`, 'gap-words': lesson, several: `${BASE}/my-files`, 'whole-lesson': lesson, 'all-learners': `${BASE}/class/${demo.classId}`, 'drag-task': lesson, 'copy-look': lesson, pdf: lesson, 'lesson-cards': lesson, dense: lesson, recap: `${BASE}/class/${demo.classId}`,
  };
  for (const [id, url] of Object.entries(at)) {
    await open(p, url); await p.waitForTimeout(700);
    if (id === 'gap-words') { await p.locator('.task-row', { hasText: 'Look back' }).first().click(); await p.locator('.gap-node').first().waitFor(); }
    if (id === 'several') { const why = await start(p, tips[id].show, id).then(() => still(p)); if (!why) wrong.push('several: nothing to point at'); await rested(p); continue; }
    const why = await follow(p, tips[id].show, id);
    if (process.env.TALK) console.log(why ? 'NO ' : 'ok ', 'tip', id, why);
    if (why) wrong.push(`${id}: ${why}`);
    await rested(p);
  }
  if (wrong.length) throw Error(`A tip’s Show me went wrong:\n${wrong.join('\n')}`);
}
// Many answers share their steps: each way there is walked once.
const PARTS = 12, WALKED = new Set(), ONCE = ANSWERS.filter((a) => a.show.length && !WALKED.has(a.show.join()) && WALKED.add(a.show.join()));
/** The pointer comes to rest on Schwa asleep: it wakes and waves, and sleeps again. Awake and waiting, its eyes follow. */
async function wakes({ p }, BASE) {
  const live = p.locator('.sw-live'), url = `${BASE}/my-files`, away = () => p.mouse.move(420, 640);
  const at = () => p.locator('.sw-spot, .topbar .right > *').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].join(); }).join(' '));
  const on = async () => { const b = await btn(p).boundingBox(); await p.mouse.move(b.x + 18, b.y + 18); };
  const gone = (ms = 4000) => live.waitFor({ state: 'detached', timeout: ms });
  /** What it does, frame by frame: how high the end of its tail is, its lean, and whether an eye is open. */
  const film = (sel, ms) => p.evaluate(([sel, ms]) => new Promise((ok) => {
    const all = [], from = performance.now(), look = () => {
      const w = document.querySelector(sel), q = (n) => w?.querySelector(`[data-p=${n}]`);
      if (q('curl')) { const n = q('curl').getAttribute('d').match(/-?[\d.]+/g).map(Number), ys = n.filter((_, i) => i % 2 && i < n.length - 1); all.push({ t: performance.now() - from, d: q('curl').getAttribute('d'), top: Math.min(...ys), lean: Number(q('me').getAttribute('transform').match(/rotate\(([-\d.]+) 0 -84\)/)[1]), open: Number(q('inkL').getAttribute('opacity')), eye: Number(q('inkL').getAttribute('cx')) }); }
      if (performance.now() - from < ms) requestAnimationFrame(look); else ok(all);
    }; look();
  }), [sel, ms]);
  const turns = (f) => { let n = 0, way = 0, last = f[0].top; for (const { top } of f) { if (Math.abs(top - last) < 6) continue; const w = Math.sign(top - last); if (way && w !== way) n++; way = w; last = top; } return n; };
  await open(p, url); await settled(p); await open(p, url); await away(); await p.waitForTimeout(1200);
  // Passing over does nothing; resting does.
  await on(); await p.waitForTimeout(40); await away(); await p.waitForTimeout(700); must(!(await live.count()), 'Schwa woke when the pointer only passed over it');
  const before = await at(); await p.evaluate(() => import('/src/schwa/wave.ts')); await on(); await live.waitFor({ timeout: 5000 });
  const wave = await film('.sw-live', 2600); // twice its time: a busy machine shows fewer frames
  must(turns(wave) >= 3, `Its tail did not wave: ${turns(wave)}`); must(wave.at(-1).open === 1, 'Its eyes were not open'); must((await at()) === before, 'Something in the bar moved');
  const after = await film('.sw-live', 900); must(turns(after) < 2, 'It waved on and on');
  await away(); await gone(); must((await btn(p).locator('.sw-body').evaluate((e) => getComputedStyle(e).visibility)) === 'visible', 'The sleeping picture did not come back');
  // Asleep, nothing runs.
  const runs = await p.evaluate(() => new Promise((ok) => { const was = requestAnimationFrame, who = []; window.requestAnimationFrame = (f) => { const at = new Error().stack; if (/schwa/.test(at)) who.push(at); return was(f); }; setTimeout(() => { window.requestAnimationFrame = was; ok({ who: who.slice(0, 1), moving: document.querySelector('.sw-spot').getAnimations({ subtree: true }).length }); }, 900); }));
  must(!runs.who.length && !runs.moving, 'Something of Schwa’s ran while it was asleep: ' + JSON.stringify(runs));
  // Back soon after: its eyes open and nothing more.
  await on(); await live.waitFor(); const again = await film('.sw-live', 900); must(again.at(-1).open === 1 && turns(again) < 2 && Math.min(...again.map((x) => x.top)) > -245, 'It waved again at once'); await away(); await gone();
  // Left half-way: back to sleep with no jump.
  await open(p, url); await away(); await p.waitForTimeout(1000); await on(); await live.waitFor(); const half = film('.sw-live', 2200); await p.waitForTimeout(420); await away(); const f = await half; await gone();
  const jump = f.slice(1).reduce((n, x, i) => Math.max(n, Math.abs(x.lean - f[i].lean) / Math.max(1, (x.t - f[i].t) / 17)), 0); must(jump < 5, `It jumped as the pointer left: ${jump}`);
  // Pressed as it waves: the one in the window goes on from there, awake.
  await open(p, url); await away(); await p.waitForTimeout(1000); await p.evaluate(() => import('/src/schwa/Stage.tsx')); await on(); await live.waitFor(); await p.waitForTimeout(500);
  const opened = film('.sw-win', 700); await p.mouse.down(); await p.mouse.up(); await win(p).waitFor(); const first = (await opened)[0]; must(first.open === 1 && first.lean > -12, 'It opened asleep, not from how it stood: ' + JSON.stringify(first)); must(!(await live.count()), 'Two of Schwa');
  // Waiting, its eyes follow the pointer; over what it waits for it is pleased, once; left alone, it looks at that.
  const eye = async () => (await film('.sw-win', 60)).at(-1).eye;
  await p.waitForTimeout(900); await p.mouse.move(60, 400); await p.waitForTimeout(700); const left = await eye(); await p.mouse.move(1290, 300); await p.waitForTimeout(700); const right = await eye(); must(right - left > 6, `Its eyes did not follow the pointer: ${left}, ${right}`);
  const q = await win(p).locator('.sw-list button').first().boundingBox(), joy = film('.sw-win', 600); await p.mouse.move(q.x + 60, q.y + 20); must((await joy).some((x) => x.open < 0.2), 'It was not pleased when the pointer came to its question');
  await p.mouse.move(q.x + 70, q.y + 22); must(!(await film('.sw-win', 250)).some((x) => x.open < 0.2), 'It was pleased twice');
  await p.mouse.move(60, 400); await p.waitForTimeout(700); const far = await eye(); await p.waitForTimeout(3800); must((await eye()) - far > 3, 'Left alone, it did not look at its question');
  await p.keyboard.press('Escape'); await win(p).waitFor({ state: 'detached' }); await p.waitForTimeout(900); must(!(await live.count()), 'It woke because its window closed');
  // The keyboard's focus, and nothing while a tip is there.
  await open(p, url); await away(); await p.waitForTimeout(900); await p.keyboard.press('Tab'); await btn(p).focus(); await live.waitFor({ timeout: 5000 }); await btn(p).blur(); await gone();
  await p.evaluate(async () => (await import('/src/schwa/store.ts')).setSchwa({ now: { mode: 'tip', id: 'dense', about: {} } })); await line(p).waitFor(); await on(); await p.waitForTimeout(500); must(!(await live.count()), 'It woke a second time beside a tip');
  // Less motion: its eyes open, and nothing else has moved.
  await p.emulateMedia({ reducedMotion: 'reduce' }); await open(p, url); await away(); await p.waitForTimeout(1000); await on(); await live.waitFor();
  const calm = () => p.evaluate(() => ['curl', 'me', 'inkL'].map((n) => { const e = document.querySelector(`.sw-live [data-p=${n}]`); return n === 'inkL' ? e.getAttribute('opacity') : e.getAttribute('d') ?? e.getAttribute('transform'); }));
  const one = await calm(); await p.waitForTimeout(700); must(JSON.stringify(await calm()) === JSON.stringify(one) && one[2] === '1' && /rotate\(-15 0 -84\)/.test(one[1]), 'It moved, with less motion asked for: ' + one.slice(1)); await away(); await gone();
}
export const schwaJourneys = (axe) => ({
  'Schwa knows the app: a timeline, and on paper, what isn’t about ELT Suite, and what it isn’t sure about': (s, B) => knows(s, B, { axe }),
  'Schwa: every element is found in the Add window by the words it says': everyElement,
  'Schwa wakes and waves when the pointer rests on it, sleeps again when it leaves, and follows the pointer while it waits': wakes,
  'Schwa: asked with the keyboard, answers from the list, says what it doesn’t know, and shows the real button': (s, B) => asks(s, B, { axe }),
  'Schwa speaks first: a tip in the bar, Show me, Not now, and its two settings': (s, B) => speaks(s, B, { axe }),
  'Schwa is quiet while keys are pressed and gone while teaching live, and learners never see it': silent,
  'Schwa on a phone: on the start pages, never first to speak, and it answers and shows what a phone has': (s, B) => onPhone(s, B, { axe }),
  'Schwa’s moments on the real screens: searches, a look, as a learner, moving a task, adding learners': moments,
  // In parts, so no one part is long.
  ...Object.fromEntries(Array.from({ length: PARTS }, (_, n) => [`Schwa: every written “Show me” leads to a real button, part ${n + 1}`, async (s, B) => { await open(s.p, `${B}/`); await everyPlace(s.p, ONCE.filter((_, i) => i % PARTS === n).map((a) => a.id)); }])),
  'Schwa on a slow computer: it waits for a page that is still opening, and says it can’t find something only when it can’t': (s, B) => slowPage(s, B),
  'Schwa: every tip’s “Show me” leads to a real button': async (s, B) => { await open(s.p, `${B}/`); await tipPlaces(s.p, B, s.demo); },
});
