// What an element looks like, for “a click changes nothing”: where every piece of text stands and how big it is
// written, and every box a reader sees (pictures, fields, buttons, anything with a border), measured from the
// corner of the page they are on. It reads what is drawn, not how the page is built, so a look that is drawn by
// other means and stands the same is the same. The ring round a chosen element and the six dots are not counted.
// Words typed where they stand: a typing box with the same words, in the same size of writing, standing over the
// place they had, is the same words (a gap's answers read “a / b” at rest and “a | b” while typed). An activity's
// typing box stands over words that stay on the page under it (test/communicative-typed.mjs measures that one).
export const snapShape = (hostSel) => {
  const host = [...document.querySelectorAll(hostSel)].find((e) => e.getClientRects().length);
  if (!host) return null;
  const o = host.getBoundingClientRect(), items = [];
  const r1 = (n) => Math.round(n * 2) / 2;
  let from = '';
  const put = (kind, r, extra) => { if (r.width > 0.5 && r.height > 0.5) items.push({ ...(globalThis.__shapeFrom && kind !== 'text' ? { t: from } : {}), kind, x: r1(r.left - o.left), y: r1(r.top - o.top), w: r1(r.width), h: r1(r.height), ...extra }); };
  const shown = (e) => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
  const SKIP = '.ca-part-edit, .el-rail, .el-quick, .el-grip, .ProseMirror-gapcursor, .ProseMirror-separator, .ProseMirror-trailingBreak, .lesson-task-surface__edit, .sr-only';
  const walk = (n) => {
    if (n.nodeType === 3) {
      const t = n.textContent.replace(/[\u200b\ufeff]/g, '').replace(/\s+/g, ' ').trim();
      if (!t) return;
      const range = document.createRange(); range.selectNodeContents(n);
      put('text', range.getBoundingClientRect(), { t: t.slice(0, 40), f: parseFloat(getComputedStyle(n.parentElement).fontSize) });
      return;
    }
    if (n.nodeType !== 1 || n.matches(SKIP) || !shown(n)) return;
    const s = getComputedStyle(n), tag = n.tagName.toLowerCase();
    if (globalThis.__shapeFrom) from = String(n.closest('[class]')?.className?.baseVal ?? n.closest('[class]')?.className ?? '').slice(0, 30) + '<' + String(n.parentElement?.closest('[class]')?.className ?? '').slice(0, 30);
    const field = ['input', 'textarea', 'select'].includes(tag);
    if (field && String(n.value ?? '').trim()) put('text', n.getBoundingClientRect(), { t: String(n.value).replace(/\s*\|\s*/g, ' / ').replace(/\s+/g, ' ').trim().slice(0, 40), f: parseFloat(s.fontSize), over: true });
    else if (['img', 'svg', 'canvas', 'video', 'iframe'].includes(tag) || field) put(tag, n.getBoundingClientRect(), {});
    else if (['Top', 'Right', 'Bottom', 'Left'].some((side) => parseFloat(s[`border${side}Width`]) > 0 && s[`border${side}Style`] !== 'none' && !/, 0\)$|transparent/.test(s[`border${side}Color`]))) put('box', n.getBoundingClientRect(), {});
    if (tag === 'svg' || field) return;
    if (n.shadowRoot) for (const c of n.shadowRoot.childNodes) walk(c);
    for (const c of n.childNodes) walk(c);
  };
  for (const c of host.childNodes) walk(c);
  return { w: r1(o.width), h: r1(o.height), items };
};

/** What differs between two looks, in words (none: the same). Half a pixel either way is the same place. */
export function shapeDiff(a, b, limit = Number(process.env.SHAPE_LIMIT ?? 4)) {
  if (!a || !b) return ['nothing shows'];
  const out = [], near = (x, y) => Math.abs(x - y) <= 0.5;
  if (!near(a.w, b.w) || !near(a.h, b.h)) out.push(`the page is ${b.w}×${b.h}, was ${a.w}×${a.h}`);
  const key = (i) => i.kind + '|' + (i.t ?? ''), name = (i) => (i.kind === 'text' ? `“${i.t}”` : i.t ? `${i.kind} “${i.t}”` : `a ${i.kind}`);
  const group = (list) => { const m = new Map(); for (const i of list) { if (!m.has(key(i))) m.set(key(i), []); m.get(key(i)).push(i); } for (const v of m.values()) v.sort((p, q) => p.y - q.y || p.x - q.x); return m; };
  const A = group(a.items), B = group(b.items);
  const same = (p, q) => near(p.x, q.x) && near(p.y, q.y) && near(p.w, q.w) && near(p.h, q.h) && (p.f === undefined || q.f === undefined || Math.abs(p.f - q.f) <= 0.1);
  // Words in a typing box stand where they stood when the box takes in the place they had, in the same size of writing.
  const within = (t, box) => t.x >= box.x - 1 && t.y >= box.y - 1 && t.x + t.w <= box.x + box.w + 1 && t.y + t.h <= box.y + box.h + 1 && Math.abs(t.f - box.f) <= 0.1;
  const fits = (p, q) => same(p, q) || (q.over && !p.over && within(p, q)) || (p.over && !q.over && within(q, p));
  for (const k of new Set([...A.keys(), ...B.keys()])) {
    const was = [...(A.get(k) ?? [])], now = [...(B.get(k) ?? [])];
    // What stands where it stood is the same thing; only the rest is compared, in reading order.
    for (let i = was.length - 1; i >= 0; i--) { const j = now.findIndex((q) => fits(was[i], q)); if (j >= 0) { was.splice(i, 1); now.splice(j, 1); } }
    for (let i = 0; i < Math.min(was.length, now.length); i++) {
      const p = was[i], q = now[i];
      if (!near(p.x, q.x) || !near(p.y, q.y)) out.push(`${name(p)} moves by ${q.x - p.x}, ${q.y - p.y}`);
      else if (!near(p.w, q.w) || !near(p.h, q.h)) out.push(`${name(p)} is ${q.w}×${q.h}, was ${p.w}×${p.h}`);
      else out.push(`${name(p)} is written at ${q.f} px, was ${p.f}`);
    }
    if (was.length > now.length) out.push(`${name(was[now.length])} is gone${was.length - now.length > 1 ? ` (${was.length - now.length} times)` : ''}`);
    if (now.length > was.length) out.push(`${name(now[was.length])} appears${now.length - was.length > 1 ? ` (${now.length - was.length} times)` : ''}`);
  }
  return out.length > limit ? [...out.slice(0, limit), `and ${out.length - limit} more`] : out;
}

// A place inside the chosen element to click next: a gap, an option, a cell, a line of its own words. The last
// one on the screen, so it is not where the first click went.
const innerPoint = ({ hostSel, first }) => {
  const host = [...document.querySelectorAll(hostSel)].find((e) => e.getClientRects().length);
  const el = document.elementFromPoint(first.x, first.y);
  let top = el; while (top && top.parentElement && top.parentElement !== host) top = top.parentElement;
  if (!top || top.parentElement !== host) return null;
  const all = (root) => [...root.querySelectorAll('*')].flatMap((e) => [e, ...(e.shadowRoot ? all(e.shadowRoot) : [])]);
  const found = all(top).filter((e) => e.matches('.gap-node, .gap-chip, .drop-chip, .choice-chip, [data-part], td, li, [role="radio"], [role="checkbox"], [role="option"], input, textarea, .mt-item, p'))
    .map((e) => e.getBoundingClientRect()).filter((r) => r.width > 3 && r.height > 3 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth)
    .map((r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 }))
    // Nothing else stands over it there (the notes under a long task, a bar).
    .filter((q) => { const at = document.elementFromPoint(q.x, q.y); return !!at && (top.contains(at) || [...top.querySelectorAll('*')].some((e) => e.shadowRoot?.contains(at))); }).filter((q) => Math.abs(q.x - first.x) > 12 || Math.abs(q.y - first.y) > 12);
  return found[found.length - 1] ?? null;
};

// A chosen block: the thin line round it takes in everything the element draws and touches no words outside it,
// one set of six dots shows, not two, and the small bar is not above it.
const chosenLook = (hostSel) => {
  const host = [...document.querySelectorAll(hostSel)].find((e) => e.getClientRects().length);
  const out = [];
  const lift = host?.querySelector('.el-lift:not(.el-lift-inline):not(.el-lift-line)') ?? host?.querySelector('.el-lift');
  // Six dots that stand level with the chosen element: its own, and any other set beside it. (The handle of another
  // line the pointer has moved on to, above or below the element, belongs to that line.)
  // One in a line of words stands in a paragraph, whose own handle is that paragraph's.
  const inLine = !!lift?.matches('.el-lift-inline, .el-lift-line');
  const level = (e) => { if (!lift) return true; if (inLine && e.matches('.block-handle')) return false; const g = e.getBoundingClientRect(), b = lift.getBoundingClientRect(); return g.top < b.bottom && g.bottom > b.top; };
  const grips = [...document.querySelectorAll('.el-rail, .el-strip, .block-handle:not(.is-away), .ProseMirror .grip')].filter((e) => { const s = getComputedStyle(e); return e.getClientRects().length && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && level(e); });
  if (grips.length > 1) out.push(`${grips.length} sets of six dots show (${grips.map((g) => String(g.className).split(' ')[0]).join(', ')})`);
  if (lift?.matches('.el-lift-inline, .el-lift-line')) return out;
  if (!host || !lift) return out;
  const b = lift.getBoundingClientRect(), a = getComputedStyle(lift, '::after');
  // The small bar never stands above a block (nothing stands above an activity), and stays in the window.
  const quick = [...document.querySelectorAll('.el-quick')].find((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  if (quick) { const q = quick.getBoundingClientRect(); if (q.top < b.top - 1 && q.bottom <= b.bottom) out.push(`the small bar stands above the element (${Math.round(b.top - q.top)} px over its top)`); if (q.left < 0 || q.top < 0 || q.right > innerWidth || q.bottom > innerHeight) out.push('the small bar is outside the window'); }
  if (a.content === 'none') return out;
  const line = { left: b.left + parseFloat(a.left), top: b.top + parseFloat(a.top), right: b.right - parseFloat(a.right), bottom: b.bottom - parseFloat(a.bottom) };
  const shown = (e) => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
  const clipped = (e) => { for (let up = e; up && up !== lift.parentElement; up = up.parentElement) if (getComputedStyle(up).overflow !== 'visible' || !shown(up)) return true; return false; };
  // Words outside the element that the line crosses or closes in.
  const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (lift.contains(n) || !n.textContent.trim() || !n.parentElement || !shown(n.parentElement) || n.parentElement.closest('.el-rail, .el-quick, .sr-only')) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    for (const r of range.getClientRects()) if (r.width > 1 && r.right > line.left + 0.5 && r.left < line.right - 0.5 && r.bottom > line.top + 0.5 && r.top < line.bottom - 0.5) { out.push(`the line touches “${n.textContent.trim().slice(0, 30)}”`); break; }
  }
  // What the element draws past the line.
  let past = 0, which = '';
  for (const e of lift.querySelectorAll('img, svg, canvas, [class]')) {
    if (!shown(e) || clipped(e.parentElement) || e.closest('.sr-only')) continue;
    const s = getComputedStyle(e), drawn = ['IMG', 'svg', 'CANVAS'].includes(e.tagName) || parseFloat(s.borderTopWidth) > 0 || !/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor) || s.backgroundImage !== 'none';
    if (!drawn) continue;
    const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    const d = Math.max(line.left - r.left, r.right - line.right, line.top - r.top, r.bottom - line.bottom);
    if (d > past) { past = d; which = String(e.className?.baseVal ?? e.className).split(' ')[0] || e.tagName; }
  }
  if (past > 1) out.push(`${which} sticks out ${Math.round(past)} px past the line`);
  return [...new Set(out)];
};

/** The firm check, after a first click at `point` (its look then is `first`): the element is clicked again, then
 *  inside it, then the click goes away to `away`. Each look is compared with the one before any click (`rest`).
 *  It ends with the element chosen once more. */
export async function shapeSteps(p, { host, rest, first, point, settled, away }) {
  const look = async () => { await settled(); await p.waitForTimeout(300); return p.evaluate(snapShape, host); };
  const click = async (q) => { await p.mouse.click(q.x, q.y); await p.waitForTimeout(400); await p.mouse.move(700, 890); };
  const out = { first: shapeDiff(rest, first), line: await p.evaluate(chosenLook, host) };
  await click(point); out.second = shapeDiff(rest, await look());
  const inner = await p.evaluate(innerPoint, { hostSel: host, first: point });
  if (inner) { await click(inner); out.inside = shapeDiff(rest, await look()); }
  const to = await away(); if (to) await click(to);
  out.away = shapeDiff(rest, await look());
  await click(point);
  return out;
}
export const shapeFaults = (s) => Object.entries(s ?? {}).filter(([, d]) => d.length).map(([when, d]) => `${{ line: 'chosen', first: 'at a click', second: 'at a second click', inside: 'at a click inside it', away: 'after a click away' }[when]}: ${d.join('; ')}`);
