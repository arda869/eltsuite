// Schwa: every written “Show me” walked in the practice app, asking, a tip, Not now, and when it is quiet.
import { ANSWERS } from '../functions/schwa/answers.js';

const say = (p) => p.locator('.sw-line .sw-says').innerText({ timeout: 5000 }).catch(() => '');
const state = (p) => p.evaluate(async () => (await import('/src/schwa/store.ts')).schwa().now.mode);
const start = (p, steps, title) => p.evaluate(async ([steps, title]) => (await import('/src/schwa/store.ts')).setSchwa({ now: { mode: 'show', title, steps, about: {} } }), [steps, title]);
const wait = async (p, ok, ms, every = 120) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await ok(); if (v) return v; await p.waitForTimeout(every); } return null; };
/** What Schwa points at now: the middle of the ring, once it has stopped moving. */
const ring = (p) => p.evaluate(() => { const r = document.querySelector('.sw-ring'); if (!r || r.hidden) return null; const b = r.getBoundingClientRect(); return b.width > 10 ? { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width } : null; });
const still = (p) => wait(p, async () => { const a = await ring(p); if (!a) return null; await p.waitForTimeout(260); const b = await ring(p); return b && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 1 ? b : null; }, 25_000);

/** Follows one Show me as a teacher would, up to its last press, which is only checked: nothing is deleted or sent. */
export async function follow(p, steps, title) {
  await start(p, steps, title);
  const last = steps.filter((s) => !s.startsWith('@')).at(-1);
  for (let n = 0; n < 9; n++) {
    const at = await still(p), line = await say(p);
    if (!at) { if (!last && (await state(p)) === 'doze') return ''; return `pointed at nothing (${line || (await state(p))})`; }
    if (process.env.TALK > 1) console.log('   ', n, line, JSON.stringify(at));
    if (/can’t find/.test(line)) return `lost: ${line}`;
    const [, i, of] = line.match(/(\d+) of (\d+)/) ?? [0, 1, 1];
    if (i === of) {
      const named = await p.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y)?.closest('button, a, [role=menuitem], [role=menuitemradio], [role=tab], textarea, .task-row, .gap-node'); return e ? (e.getAttribute('aria-label') || e.innerText || e.tagName).replace(/\s+/g, ' ') : ''; }, at);
      if (!named) return 'the last step is covered or is not a control';
      const want = last.replace(/ \| .*/, '').match(/^(item|button|menu|option):(.*)$/)?.[2];
      if (want && !want.split('|').some((w) => named.toLowerCase().includes(w.split('*')[0].replace(/…$/, '').trim().toLowerCase()))) return `points at “${named.slice(0, 60)}”, not ${want}`;
      return '';
    }
    const press = async () => { const to = (await still(p)) ?? at; if (/Double-click/.test(line)) await p.mouse.dblclick(to.x, to.y); else await p.mouse.click(to.x, to.y); };
    await press();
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
  for (const a of ANSWERS) {
    if (only && !only.includes(a.id)) continue;
    const at = Date.now(), why = await follow(p, a.show, a.q).catch((e) => String(e.message).slice(0, 200));
    if (why) wrong.push(`${a.id}: ${why}`);
    if (process.env.TALK) console.log(why ? 'NO ' : 'ok ', a.id, Date.now() - at, why);
    await rested(p);
  }
  if (wrong.length) throw Error(`Show me went wrong:\n${wrong.join('\n')}`);
}
