// Communicative activities and every box but a reading text look exactly the same in a
// regular, a Young learner and an Exam Prep lesson, and a task starts the same way: title, instruction, line, task.
// Every element's real look is compared, as a learner sees it. Run against the test server: BASE_URL, ONLY=<part of a name>.
import { chromium } from 'playwright';
import { demoReady } from './demo-ready.mjs';
import { TASKS, seedDense } from './dense-lesson.mjs';
const B = process.env.BASE_URL || 'http://127.0.0.1:5199', only = process.env.ONLY;
const p = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }, { type: 'text', text: ' bold', marks: [{ type: 'bold' }] }] });
const list = { type: 'bulletList', content: ['one', 'two'].map((t) => ({ type: 'listItem', content: [p(t)] })) };
const box = (style, label) => ({ type: 'textBox', attrs: { style, tone: 'sand', label, meta: '', side: 'left', symbol: '!' }, content: [p('Use this with a length of time.'), list, p('The last line.')] });
const boxes = [['info', 'Good to know'], ['box', 'Tip'], ['exam', 'Questions 1 to 4'], ['sticky', ''], ['email', 'Sunday'], ['browser', 'News'], ['notebook', 'My notes'], ['message', 'Sam'], ['speech', 'Alex'], ...['label', 'ribbon', 'notepad', 'owl'].map((look) => ['info', 'Good to know', look])]
  .map(([k, l, look]) => { const one = box(k, l); if (look) one.attrs.more = { look }; return { id: 'box-' + (look ?? k), title: 'A box', instructions: 'Look at the box.', content: [one] }; });
boxes.push({ id: 'box-line-numbers', title: 'A box', instructions: 'Look at the box.', content: [{ ...box('box', 'Tip'), attrs: { ...box('box', 'Tip').attrs, numbering: 'lines' }, content: Array.from({ length: 6 }, (_, i) => p(`Line ${i + 1}.`)) }] });
const b = await chromium.launch(), STYLES = ['adult', 'young', 'exam'], found = {};
let bad = 0, all = [];
const differs = (a, b) => !!a && Object.entries(b.looks).some(([key, look]) => a.looks[key] && Object.entries(look).some(([q, v]) => a.looks[key][q] !== v));
// The lesson style belongs to the class, so each style has a browser (and a class) of its own.
async function look(style, again) {
  const c = await b.newContext({ viewport: { width: 1180, height: 860 }, reducedMotion: 'reduce' }), t = await c.newPage(), seen = (found[style] ??= {});
  const demo = await demoReady(t, B + '/dev.html?seed&as=teacher');
  const kinds = await t.evaluate(async () => {
    const { communicativeFixture } = await import('/test/communicative-fixtures.ts'), { OFFERED_KINDS } = await import('/src/communicative/model.ts');
    return OFFERED_KINDS.filter((k) => k !== 'maze').map((k) => ({ k, n: communicativeFixture(k) }));
  });
  all = [...boxes, ...kinds.map((x) => ({ id: 'ca-' + x.k, title: x.k, instructions: 'Work together.', content: [x.n] }))].filter((x) => !only || x.id.includes(only));
  while (look.busy) await new Promise((r) => setTimeout(r, 50));
  look.busy = true; TASKS.splice(0, TASKS.length, ...all.map((x) => structuredClone(x))); // seedDense reads TASKS when it is called
  const id = await seedDense(t, demo, { style }); look.busy = false;
  await t.goto('about:blank');
  const m = await c.newPage(); m.setDefaultTimeout(60000);
  await m.goto(B + '/dev.html?as=Mia'); await m.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1'); await m.waitForLoadState('networkidle');
  for (const x of again ?? all) {
      const there = m.locator('.task-body :is(.ca, .one-look)').first(); await m.goto(`${B}/learn/${id}?task=${x.id}`).then(() => there.waitFor()).catch(async () => { await m.goto(`${B}/learn/${id}?task=${x.id}`); await there.waitFor(); }); /* a page that hung while loading is opened once more */ if (x.id.startsWith('ca-') && x.id !== 'ca-speaking') { const frame = m.locator('.task-body .ca[data-fit]').first(); await frame.waitFor({ timeout: 30000 }).catch(async () => { await m.goto(`${B}/learn/${id}?task=${x.id}`); await frame.waitFor(); }); } /* the frame it plays in, which a slow computer gives late (opened once more, as above); Speaking has none */
      if (/^ca-(?!board$|speaking$|goFish$|ships$|secretPicture$)/.test(x.id)) /* those five aren't fitted */ await m.locator('.task-body .fb-on').first().waitFor({ timeout: 25000 }).catch(() => console.log(`  ${x.id}, ${style}: not fitted to its frame`)); /* fitted to its frame */ await m.waitForTimeout(700);
      // A part that arrives late can start the fitting again: measured once it is back in its frame.
      if (x.id.startsWith('ca-') && x.id !== 'ca-speaking') await m.locator('.task-body .ca[data-fit]').first().waitFor({ timeout: 60000 }).catch(async (e) => { throw new Error(`${x.id}, ${style}: ${e.message}\n${await m.evaluate(() => [...document.querySelectorAll('.task-body, .task-body .ca, .frame-body')].map((n) => `${n.className} ${n.clientWidth}x${n.clientHeight} ${n.getAttribute('style') ?? ''} ${getComputedStyle(n).overflowY}`).join('\n'))}`); });
      const measure = () => m.evaluate((style) => {
        const f = document.querySelector('.task-frame');
        if (f.dataset.lessonStyle !== style) throw new Error(`This lesson is ${f.dataset.lessonStyle}, not ${style}`);
        const y = f.getBoundingClientRect().top, at = (s) => { const r = f.querySelector(s).getBoundingClientRect(); return `${Math.round(r.top - y)} ${Math.round(r.height)}`; };
        const props = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing', 'textTransform', 'textAlign', 'color', 'backgroundColor', 'borderTopWidth', 'borderTopStyle', 'borderTopColor', 'borderLeftWidth', 'borderRadius', 'boxShadow', 'padding', 'margin', 'fill', 'stroke', 'display'];
        const looks = {};
        for (const root of f.querySelectorAll('.task-body :is(.ca, .one-look)')) for (const e of [root, ...root.querySelectorAll('*')]) {
          // People have their own colours, and who is there differs. A game with a look of its own (.mini) starts in the one for its age group.
          if (e.closest('.avatar, .sticker, .ca-token, .plp, .ct-counter, .mini') || !e.getClientRects().length) continue;
          const s = getComputedStyle(e), key = e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : '');
          looks[key] ??= Object.fromEntries(props.map((q) => [q, s[q]]));
        }
        return { looks, head: `title ${at('.task-title').split(' ')[0]}, instruction ${at('.task-instr').split(' ')[0]}, head ${at('.frame-head')}, task ${at('.frame-body').split(' ')[0]}` };
      }, style);
      // Until three looks at the page agree: a frame still being fitted has another height, and with it another size of card.
      const isPlaced = async () => !x.id.startsWith('ca-') || x.id === 'ca-speaking' || await m.locator('.task-body .ca[data-fit]').count() > 0;
      const rest = async () => {
        for (let n = 0, was = '', same = 0; ; n++) { if (n === 90) throw new Error(`${x.id}, ${style}: the page never came to rest, so it can’t be compared`); /* a busy machine needs longer */ const before = await isPlaced() /* fitted when it was measured, not only just after */; seen[x.id] = await measure(); const now = JSON.stringify(seen[x.id]), placed = before && await isPlaced(); same = now === was && placed ? same + 1 : 0; if (same === 2) break; /* between two fittings an activity has no frame for a moment */ was = now; await m.waitForTimeout(500); }
      };
      await rest();
      // Another size than the regular one: opened once more, as a busy machine can fit an activity to a page that is still arriving. A real difference is there again.
      if (style !== 'adult' && x.id.startsWith('ca-')) {
        for (let n = 0; !found.adult?.[x.id]?.done && n < 1200; n++) await new Promise((r) => setTimeout(r, 100));
        if (differs(found.adult?.[x.id], seen[x.id])) { console.log(`  ${x.id}, ${style}: looked at once more`); await m.reload(); await there.waitFor(); await m.locator('.task-body .ca[data-fit]').first().waitFor({ timeout: 60000 }).catch(() => {}); await m.waitForTimeout(3000); await rest(); }
      } else if (seen[x.id]) seen[x.id].done = true;
  }
  await c.close();
}
try {
  await Promise.all(STYLES.map((s) => look(s)));
  // The other two alike and only the regular one apart: that one may have been measured before it was fitted, so it is opened once more too.
  const apart = all.filter((x) => x.id.startsWith('ca-') && differs(found.adult[x.id], found.young[x.id]) && !differs(found.young[x.id], found.exam[x.id]));
  if (apart.length) { console.log(`  regular, looked at once more: ${apart.map((x) => x.id).join(', ')}`); await look('adult', apart); }
  for (const x of all) {
    const seen = Object.fromEntries(STYLES.map((s) => [s, found[s][x.id]])), wrong = [];
    if (!Object.keys(seen.adult.looks).length) wrong.push('nothing to compare');
    // A young learner's speech bubble is rounder, with bigger words: chosen by the owner.
    for (const style of x.id === 'box-speech' ? ['exam'] : ['young', 'exam']) {
      if (seen[style].head !== seen.adult.head) wrong.push(`${style}: starts differently: ${seen[style].head} (regular: ${seen.adult.head})`);
      for (const [key, look] of Object.entries(seen[style].looks)) for (const [q, v] of Object.entries(look)) if (seen.adult.looks[key] && seen.adult.looks[key][q] !== v) wrong.push(`${style}: ${key} ${q}: ${v} (regular: ${seen.adult.looks[key][q]})`);
    }
    bad += wrong.length; console.log(wrong.length ? '✗' : '✓', x.id); for (const w of wrong.slice(0, 12)) console.log('   ', w);
  }
} finally { await b.close(); }
console.log(bad ? `${bad} differences` : 'The same in every style.'); process.exitCode = bad ? 1 : 0;
