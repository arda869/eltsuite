// In Dense every element of a lesson sits closer than in Cozy, on screen and on paper: nothing keeps the padding,
// margins or gaps of Cozy. Every item a teacher can add (test/fixtures/add-contents.json) is drawn both ways and
// measured. Run against the test server: BASE_URL. ONLY=<part of a key>, STYLE=adult|young|exam, ALL=1 for every line.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { demoReady } from './demo-ready.mjs';
import { TASKS, seedDense } from './dense-lesson.mjs';
const B = process.env.BASE_URL || 'http://127.0.0.1:5199', only = process.env.ONLY, style = process.env.STYLE || 'adult', where = process.env.WHERE || 'screen,paper';
// Boards and games keep a fixed shape, so their height is not their spacing.
const FIXED = /^(activity-|mini-|flash-|flashdeck|pagebreak|column$|inline-video|drawboard|b-dialogue-)/;
const items = Object.entries(JSON.parse(readFileSync(new URL('./fixtures/add-contents.json', import.meta.url)))).filter(([k]) => !FIXED.test(k) && (!only || only.split(',').some((o) => k.includes(o))));
const words = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
// An item starts empty; a little text shows its room.
const filled = (n) => { const c = structuredClone(n); (function walk(x) { if (x.type === 'paragraph' && !x.content?.length) x.content = [{ type: 'text', text: 'Some words to read here.' }]; (x.content ?? []).forEach(walk); })(c); return c; };
const list = items.map(([key, x]) => ({ key, label: x.label, content: x.content.map(filled) }));
/** Its height, and the space in it (padding, margins and gaps, up and down) of six pixels or more, by element. */
const measure = `(els) => {
  const rs = els.map((e) => e.getBoundingClientRect()).filter((r) => r.height), h = rs.length ? Math.max(...rs.map((r) => r.bottom)) - Math.min(...rs.map((r) => r.top)) : 0, air = {};
  for (const root of els) for (const e of [root, ...root.querySelectorAll('*')]) {
    if (e.closest('svg, .cd-side, .tiptap') || !e.getClientRects().length) continue;
    const s = getComputedStyle(e), name = e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\\s+/).slice(0, 3).join('.') : '');
    for (const p of ['paddingTop', 'paddingBottom', 'marginTop', 'marginBottom', 'rowGap']) { const v = parseFloat(s[p]); if (p === 'rowGap' && !/grid/.test(s.display) && !(/flex/.test(s.display) && (s.flexDirection === 'column' || s.flexWrap === 'wrap') && e.children.length > 1)) continue; if (v >= 6) air[name + ' ' + p] ??= Math.round(v * 10) / 10; }
  }
  return { h: Math.round(h), air };
}`;
const b = await chromium.launch();
async function screen(density) {
  const c = await b.newContext({ viewport: { width: 1180, height: 900 }, reducedMotion: 'reduce' }), t = await c.newPage(), out = {};
  const demo = await demoReady(t, B + '/dev.html?seed&as=teacher'), groups = [];
  for (let i = 0; i < list.length; i += 12) groups.push(list.slice(i, i + 12));
  while (screen.busy) await new Promise((r) => setTimeout(r, 50));
  screen.busy = true; const keep = [...TASKS]; TASKS.splice(0, TASKS.length, ...groups.map((g, i) => ({ id: 'g' + i, title: 'Items', instructions: 'Look.', content: g.flatMap((x) => [words('§' + x.key), ...x.content]).concat(words('§end')) })));
  const id = await seedDense(t, demo, { density, style }); TASKS.splice(0, TASKS.length, ...keep); screen.busy = false;
  await t.goto('about:blank'); const m = await c.newPage(); m.setDefaultTimeout(60000);
  await m.goto(B + '/dev.html?as=Mia'); await m.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1'); await m.waitForLoadState('networkidle');
  for (let i = 0; i < groups.length; i++) {
    await m.goto(`${B}/learn/${id}?task=g${i}`); await m.getByText('§end', { exact: true }).waitFor(); await m.waitForTimeout(1500);
    if (process.env.SHOTS) await m.locator('.task-frame .task-body').first().screenshot({ path: `${process.env.SHOTS}/${style}-${density}-${i}.png` });
    Object.assign(out, await m.evaluate(`(() => { const measure = ${measure}, out = {}; let key = '', els = [];
      const marks = [...document.querySelectorAll('.task-body *')].filter((e) => !e.children.length && /^§/.test(e.textContent.trim())), top = marks[0].closest('.task-body');
      const row = (e) => { while (e.parentElement !== top) e = e.parentElement; return e; }, starts = new Map(marks.map((e) => [row(e), e.textContent.trim().slice(1)]));
      for (const e of top.children) { if (starts.has(e)) { if (key) out[key] = measure(els); key = starts.get(e); els = []; } else els.push(e); }
      return out; })()`));
  }
  await c.close(); return out;
}
async function paper() {
  const c = await b.newContext(), t = await c.newPage(); await demoReady(t, B + '/dev.html?seed&as=teacher');
  const html = await t.evaluate(async ({ list, style }) => {
    const { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
    return Object.fromEntries(['cozy', 'dense'].map((density) => [density, worksheetHtml('Items', list.map((x) => ({ kind: 'task', task: flattenTask({ id: x.key, title: '', instructions: '§' + x.key, content: { type: 'doc', content: x.content } }, style) })), { header: true, key: false, paper: 'A4', density, columns: 1, accent: '#5b8881', className: 'B1', level: 'B1', lessonStyle: style, origin: location.origin })]));
  }, { list, style });
  const out = {};
  for (const [density, h] of Object.entries(html)) {
    const o = await c.newPage(); await o.setViewportSize({ width: 900, height: 1200 }); await o.setContent(h, { waitUntil: 'domcontentloaded' }); await o.waitForFunction(() => window.__laidOut, null, { timeout: 60000 });
    if (process.env.SHOTS) await o.screenshot({ path: `${process.env.SHOTS}/paper-${style}-${density}.png`, fullPage: true });
    out[density] = await o.evaluate(`(() => { const measure = ${measure}, by = {}; let k = ''; for (const u of document.querySelectorAll('.unit.task')) { k = u.querySelector('.ex-text')?.textContent.match(/§([\\w-]+)/)?.[1] ?? k; (by[k] ??= []).push(...u.querySelectorAll('.ex-body')); } return Object.fromEntries(Object.entries(by).map(([k, els]) => [k, measure(els)])); })()`);
    await o.close();
  }
  await c.close(); return out;
}
let bad = 0;
const report = (place, cozy, dense) => {
  for (const x of list) {
    const a = cozy[x.key], d = dense[x.key]; if (!a || !d || !a.h) continue;
    const stuck = Object.entries(d.air).filter(([k, v]) => a.air[k] !== undefined && v >= a.air[k] - 0.4).map(([k, v]) => `${k} ${v}`);
    // Dense paper has two columns, so what is wide wraps: there, only the space counts.
    if (stuck.length || (place === 'screen' && d.h >= a.h)) { bad++; console.log('✗', place, x.key, `${a.h} → ${d.h}`, stuck.slice(0, 8).join('; ')); } else if (process.env.ALL) console.log('✓', place, x.key, `${a.h} → ${d.h} (${Math.round(d.h / a.h * 100)}%)`);
  }
};
try {
  if (where.includes('screen')) { const [cozy, dense] = await Promise.all(['cozy', 'dense'].map(screen)); report('screen', cozy, dense); }
  if (where.includes('paper')) { const { cozy, dense } = await paper(); report('paper', cozy, dense); }
} finally { await b.close(); }
console.log(bad ? `${bad} items keep some of their Cozy room.` : 'Every item sits closer in Dense.'); process.exitCode = bad ? 1 : 0;
