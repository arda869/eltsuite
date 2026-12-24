// The pieces of a lesson that can't be text on a slide, as pictures of how they look in the lesson: a timeline, a
// chart or a map, a calendar, a clock, a word snake, the phonemic chart, a crowded diagram. The lesson's own component
// draws each one, on a light page nobody sees (lessonPage.ts). The small icons over a title are made here too.
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { MemoryRouter } from 'react-router-dom';
import { renderToStaticMarkup } from 'react-dom/server';
import type { JSONContent } from '@tiptap/react';
import { TaskRenderer } from '../components/TaskRenderer';
import { iconSvg } from '../lib/identityIcons';
import type { LessonStyle } from '../lib/lessonStyle';
import { questionIds, splitKey, type AnswerKey } from '../lib/questions';
import type { WsItem } from '../lib/worksheet';
import { YoungArt } from '../lessons/young';
import { readable } from './deck';
import type { CardLook } from './look';
import { lessonPage, type LessonPage } from './lessonPage';
import type { Drawing, Pic } from './pieces';

/** The element of the lesson a drawing is of. */
function nodeOf(what: Drawing): JSONContent | null {
  if (!('block' in what)) return null;
  const b = what.block, phon = b.kind === 'p' ? b.runs.find((r) => r.phon)?.phon : undefined;
  if (phon) return { type: phon.type, attrs: phon.a };
  if (!b.from) return null;
  // Its title and sentence are written on the slide. A pair's calendar has the days only: whose week is whose stays with them.
  return ['diagram', 'timeline', 'calendar', 'clock'].includes(b.kind) ? { ...b.from, attrs: { ...b.from.attrs, title: '', prompt: '', sentence: '', ...(b.kind === 'calendar' ? { pair: null } : {}) } } : b.from;
}

/** Around everything that can be seen in it, so a clock isn't a wide strip with a clock at one end. */
function seen(root: HTMLElement): { x: number; y: number; w: number; h: number } | null {
  const win = root.ownerDocument.defaultView!, home = root.getBoundingClientRect(), box = { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity };
  const take = (r: DOMRect, more = 0) => { if (r.width < 1 || r.height < 1) return; box.l = Math.min(box.l, r.left - more); box.t = Math.min(box.t, r.top - more); box.r = Math.max(box.r, r.right + more); box.b = Math.max(box.b, r.bottom + more); };
  const clear = (v: string) => !v || v === 'transparent' || /,\s*0\)$|\/\s*0\)$/.test(v);
  const walk = (el: Element) => {
    const css = win.getComputedStyle(el);
    if (css.display === 'none' || css.visibility === 'hidden' || Number(css.opacity) === 0) return;
    if (/^(svg|img|canvas)$/i.test(el.tagName)) return take(el.getBoundingClientRect());
    if (el !== root && (!clear(css.backgroundColor) || css.backgroundImage !== 'none' || (parseFloat(css.borderTopWidth) && css.borderTopStyle !== 'none'))) take(el.getBoundingClientRect(), css.boxShadow !== 'none' ? 6 : 0);
    for (const n of el.childNodes) {
      if (n.nodeType === 1) walk(n as Element);
      else if (n.nodeType === 3 && n.textContent?.trim()) { const range = root.ownerDocument.createRange(); range.selectNodeContents(n); take(range.getBoundingClientRect()); }
    }
  };
  walk(root);
  if (box.r <= box.l) return null;
  const l = Math.max(home.left, box.l - 2), t = Math.max(home.top, box.t - 2), r = Math.min(home.right, box.r + 2), b = Math.min(home.bottom, box.b + 2);
  return { x: l - home.left, y: t - home.top, w: r - l, h: b - t };
}

const wait = (ms: number) => new Promise((done) => window.setTimeout(done, ms));
/** Everything has come: the parts that load by themselves, the pictures and the letters. */
async function settled(page: LessonPage, el: HTMLElement) {
  for (let last = -1, same = 0, k = 0; k < 80 && same < 3; k++) { await wait(30); const now = el.scrollHeight * 1000 + el.querySelectorAll('*').length; same = now === last && !el.querySelector('.loader, .loading') ? same + 1 : 0; last = now; }
  await Promise.all([...el.querySelectorAll('img')].map((i) => i.decode().catch(() => null)));
  // The picture is drawn on a canvas of this page, so the letters have to be here too.
  const used = new Set([...el.querySelectorAll('*')].map((x) => page.doc.defaultView!.getComputedStyle(x).fontFamily.split(',')[0].replace(/["']/g, '').trim()));
  await Promise.all([page.doc, document].flatMap((d) => [...d.fonts].filter((f) => used.has(f.family.replace(/["']/g, ''))).map((f) => f.load().catch(() => null))));
}

/** Small words are larger: they are read from the back of a room. */
const LARGER = '.cal-corner, .cal-dow { font-size: 16px !important; padding: 7px 8px !important; } .cal-time { font-size: 15.5px !important; padding: 8px 8px 0 !important; } .cal-date { font-size: 15px !important; } .cal-ev { font-size: 16.5px !important; } .cal-cell { min-height: 42px !important; } .cal-how { display: none !important; } .tl-end { font-size: 15px !important; } .tl-now text { font-size: 16px !important; } .tl-label { font-size: 20px !important; }';
/** What html2canvas can't do: lines drawn as a shadow inside a box, and words in a box that stands in a line. */
function drawable(root: HTMLElement) {
  const win = root.ownerDocument.defaultView!;
  for (const el of root.querySelectorAll<HTMLElement>('*')) {
    if (!el.style) continue;
    const css = win.getComputedStyle(el), shadows = css.boxShadow.split(/,(?![^(]*\))/), outside = shadows.filter((x) => !x.includes('inset'));
    if (outside.length < shadows.length) el.style.setProperty('box-shadow', outside.join(',') || 'none', 'important');
    for (const inside of shadows.filter((x) => x.includes('inset'))) {
      const [x = 0, y = 0, blur = 0, spread = 0] = [...inside.replace(/^\s*[a-z]+\([^)]*\)/, '').matchAll(/(-?[\d.]+)px/g)].map((m) => Number(m[1])), color = /[a-z]+\([^)]*\)/.exec(inside)?.[0];
      if (!color || blur) continue;
      const side = x > 0 && !y ? 'left' : y < 0 && !x ? 'bottom' : !x && !y && spread > 0 ? '' : null, wide = Math.abs(x || y || spread);
      if (side !== null) el.style.setProperty(side ? `border-${side}` : 'border', `${wide}px solid ${color}`, 'important');
    }
    if (/^inline-(flex|grid|block)$/.test(css.display) && css.position === 'static') { el.style.position = 'relative'; el.style.zIndex = '0'; }
  }
}

async function draw(page: LessonPage, what: Drawing, width: number): Promise<Pic | null> {
  const node = nodeOf(what);
  if (!node) return null;
  const { content, key } = splitKey({ type: 'doc', content: [node] }, true), shown: AnswerKey = 'full' in what && what.full ? Object.fromEntries(questionIds(content).filter((q) => key[q.id]).map((q) => [q.id, key[q.id]])) : {};
  const box = page.doc.createElement('div'), body = page.doc.createElement('div');
  box.className = 'frame-inner'; body.className = 'frame-body teach-view'; body.style.cssText = `width:${width}px;padding:0;overflow:visible`;
  const larger = page.doc.createElement('style');
  larger.textContent = LARGER;
  box.append(larger, body); page.frame.replaceChildren(box);
  const root = createRoot(body);
  try {
    flushSync(() => root.render(<MemoryRouter><TaskRenderer layout="single" content={content} responses={{}} disabled teacher revealed={shown} /></MemoryRouter>));
    await settled(page, body);
    // Of a word snake only the snake: its clues are text on the slide, and nothing is circled there yet.
    if (node.type === 'pq') for (let x: Element | null = body.querySelector('svg.snk'); x && x !== body; x = x.parentElement) for (const other of x.parentElement!.children) if (other !== x) (other as HTMLElement).style.setProperty('display', 'none', 'important');
    drawable(body);
    const at = seen(body);
    if (!at || at.w < 20 || at.h < 20) return null;
    const [{ default: html2canvas }, { plainColours }] = await Promise.all([import('html2canvas'), import('../lib/pdfMake')]);
    plainColours(page.doc);
    const scale = Math.min(3, 2400 / at.w), canvas = await html2canvas(body, { scale, x: at.x, y: at.y, width: at.w, height: at.h, backgroundColor: '#ffffff', logging: false, useCORS: true, windowWidth: page.doc.documentElement.clientWidth });
    return canvas.width && canvas.height ? { data: canvas.toDataURL('image/png'), w: at.w, h: at.h } : null;
  } finally { root.unmount(); }
}

/** Draws pieces one after another on one page, which is put away when there have been none for a while. */
export function lessonDrawer(look: CardLook, style: LessonStyle): (what: Drawing, width: number) => Promise<Pic | null> {
  let page: Promise<LessonPage> | null = null, before: Promise<unknown> = Promise.resolve(), idle = 0, waiting = 0;
  const away = () => { const done = page; page = null; void done?.then((p) => p.close(), () => {}); };
  const once = async (what: Drawing, width: number) => draw(await (page ??= lessonPage(look, style, 1024)), what, width);
  return (what, width) => {
    window.clearTimeout(idle); waiting++;
    const mine = before.then(async () => {
      // A second try on a new page: a question and its answers are never drawn in two ways because one of them failed.
      try { return await once(what, width).catch(() => { away(); return once(what, width); }); }
      catch (e) { console.warn('A piece of the lesson is drawn as on paper.', e); return null; }
      finally { if (!--waiting) idle = window.setTimeout(away, 4000); }
    });
    before = mine;
    return mine;
  };
}

/** The icons of the kinds of activity, and what to do in a young learners' lesson, by name: `Activation`’s id, `do:write`. */
export async function headIcons(items: WsItem[], look: CardLook, style: LessonStyle): Promise<Record<string, Pic>> {
  const svgs: Record<string, string> = {};
  const kinds = items.flatMap((i) => (i.kind === 'task' ? [i.task] : []));
  for (const t of kinds) if (t.identity?.icon) { const svg = iconSvg(t.identity.icon, '96'); if (svg) svgs[t.identity.id] = svg.replace(/currentColor/g, readable(t.identity.colour || look.accent, look.head.from, 4.6)); }
  const out: Record<string, Pic> = {};
  await Promise.all(Object.entries(svgs).map(async ([name, svg]) => {
    const c = document.createElement('canvas');
    c.width = c.height = 192;
    if (await stamp(c, svg, 192)) out[name] = { data: c.toDataURL('image/png'), w: 192, h: 192 };
  }));
  // What to do in a young learners' task, as large as in the lesson and on its tile if it has one.
  const doing = [...new Set(style === 'young' ? kinds.flatMap((t) => t.icons ?? []) : [])];
  if (!doing.length) return out;
  const page = await lessonPage(look, style, 400), win = page.doc.defaultView!;
  try {
    for (const action of doing) {
      page.frame.innerHTML = `<div class="frame-head"><div class="yl-instr"><span class="yl-cues n1"><span class="yl-cue yl-cue-${action}">${renderToStaticMarkup(<YoungArt action={action} />)}</span></span></div></div>`;
      const tile = page.frame.querySelector('.yl-cue')!, css = win.getComputedStyle(tile), size = tile.getBoundingClientRect().width || 36, art = tile.querySelector('svg')!.getBoundingClientRect().width || size, c = document.createElement('canvas'), g = c.getContext('2d')!;
      c.width = c.height = size * 4;
      g.beginPath(); g.roundRect(0, 0, c.width, c.height, (parseFloat(css.borderTopLeftRadius) || 0) * 4); g.fillStyle = css.backgroundColor; g.fill();
      const svg = tile.innerHTML.replace(/var\((--[\w-]+)\)/g, (_m, name: string) => css.getPropertyValue(name).trim() || '#ffffff').replace(/currentColor/g, look.title.color);
      if (await stamp(c, svg, art * 4)) out['do:' + action] = { data: c.toDataURL('image/png'), w: size, h: size };
    }
  } finally { page.close(); }
  return out;
}
/** An SVG in the middle of a canvas. */
async function stamp(c: HTMLCanvasElement, svg: string, size: number): Promise<boolean> {
  // An SVG with its size in it, so it isn't made larger from a small one.
  svg = svg.replace(/(<svg[^>]*?) width="[^"]*"/, '$1').replace(/(<svg[^>]*?) height="[^"]*"/, '$1').replace('<svg', `<svg width="${size}" height="${size}"`);
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.includes('xmlns=') ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'));
  try { await img.decode(); } catch { return false; }
  c.getContext('2d')!.drawImage(img, (c.width - size) / 2, (c.height - size) / 2, size, size);
  return true;
}
