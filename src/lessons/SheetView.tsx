import type { JSONContent } from '@tiptap/react';
import { NSelect } from '../components/Select';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { UiIcon } from '../components/UiIcon';
import { DOTS } from '../editor/nodes';
import { YOUNG_ICONS, type YoungAction } from './young';
import { openMenu, type MenuItem } from '../components/ContextMenu';
import { keyLabel } from '../lib/keys';
import { PART_PAGE_MM, SHARE_GAP_MM, SHARE_OUT_MM, type SheetLayout } from '../lib/worksheetHtml';
import { fitActivity } from '../lib/activityFit';
import { layoutWorksheets } from '../lib/worksheetPages';
import { placeChoice, placeLabel, type PlaceChoice } from '../communicative/paperKinds';
import type { PaperBreak } from '../lib/worksheet';

// Worksheet view of a lesson: the same tasks, on A4 pages, in one column (Cozy) or two (Dense), in the printed house style
// (see "How printed worksheets look" in CLAUDE.md). Every task you are not editing is drawn by the
// print engine itself, so the page is what prints. The task you are editing is edited right there on
// the page. A task never splits across two pages: when it would, it moves to the top of the next one,
// and a section heading goes with it. Nothing here is a copy, so the digital lesson is always the same.
// The worksheets follow the lesson's pages, laid out by the same function as the print.

const MM = 96 / 25.4;
export const PAGE = { w: 210 * MM, h: 297 * MM, band: 30 * MM, pad: 7 * MM, foot: 14 * MM, side: 13 * MM, gap: 28 };
const P = PAGE.h + PAGE.gap;

// The roomy one-column page (Cozy), for pieces made without a layout.
const COZY: SheetLayout = { dense: false, cols: 1, side: 13, band: 30, pad: 7, foot: 14, gap: 0, unitGap: 5, sectionGap: 3 };
// worksheets: the sheets of their own (boards, cards, Learner A and B), which follow the lesson.
export type SheetParts = { css: string; band: string; foot: string; layout?: SheetLayout; worksheets?: string };
export type SheetBlock = { breakBefore?: PaperBreak | null; place?: PlaceChoice | null; measure?: string; note?: string; id: string; html?: string; node?: ReactNode; on?: boolean; onClick?: () => void; heading?: boolean; label?: string; onDelete?: () => void; deleteLabel?: string; title?: string };

// The print styles, for a shadow root: our own copies of the two typefaces under their own names, so
// the app's own fonts stay as they are.
let fontsIn = false;
function useShadowCss(css: string) {
  return useMemo(() => {
    const faces = css.match(/@font-face[^}]*}/g) ?? [];
    if (!fontsIn && faces.length) {
      const st = document.createElement('style');
      st.textContent = faces.map((f) => f.replace(/Fraunces/, 'WsFraunces').replace(/Karla/, 'WsKarla')).join('\n');
      document.head.appendChild(st);
      fontsIn = true;
    }
    return (
      ':host { display: block; color: var(--ink); font: 10.2pt/1.5 WsFraunces, Georgia, serif; }\n' +
      css
        .replace(/@font-face[^}]*}/g, '')
        .replace(/:root/g, ':host')
        .replace(/@page[^}]*}/g, '')
        .replace(/\bFraunces\b/g, 'WsFraunces')
        .replace(/\bKarla\b/g, 'WsKarla')
        // The body's type (Dense sets it smaller) is the page's: the shadow root has no body.
        .replace(/(^|\n)body \{/g, '$1:host {') + '\n.unit:last-child:not(.section) { padding-bottom: 0; }'
    );
  }, [css]);
}

// A piece of the printed page, drawn by the print engine in its own shadow root.
function Piece({ css, html, className }: { css: string; html: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = el.shadowRoot ?? el.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${css}</style>${html}`;
  }, [css, html]);
  return <div ref={ref} className={className} />;
}

/** One task as it prints, scaled to fit its panel. The SuiteScript window shows it beside the code. */
export function SheetTaskPreview({ parts, html }: { parts: SheetParts; html: string }) {
  const css = useShadowCss(parts.css);
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const width = PAGE.w - 2 * PAGE.side;
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setScale(Math.max(0.2, Math.min(1, (el.clientWidth - 32) / width)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={box} className="sh-task-preview">
      <div className="sh-task-preview__paper" style={{ width, zoom: scale }}>
        <Piece css={css} html={html} />
      </div>
    </div>
  );
}

// The activities' worksheets, after the lesson's pages: whole pages, laid out by the print's own function. A
// landscape page stands the right way round, as wide as the pages above it. Click one to edit its task.
// host: the lesson's own pages, whose lines say who takes which half.
function WorksheetPages({ css, html, foot, scale, host, lines, lessonPages, onPick }: { lessonPages: number; css: string; html: string; foot: string; scale: number; host: React.RefObject<HTMLDivElement | null>; lines: string; onPick: (task: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = el.shadowRoot ?? el.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${css}</style><style>${PAGES_CSS}</style><div class="ws-pages"></div><template>${html}</template>`;
    const pages = root.querySelector<HTMLElement>('.ws-pages')!, template = root.querySelector('template')!;
    let off = false;
    const lay = () => {
      if (off) return;
      pages.style.zoom = '1';
      pages.replaceChildren();
      layoutWorksheets([...template.content.children] as HTMLElement[], pages, foot, fitActivity, [...(host.current?.querySelectorAll<HTMLElement>('.sh-hit > div') ?? [])].flatMap((x) => (x.shadowRoot ? [x.shadowRoot] : [])), lessonPages);
      pages.style.zoom = '';
    };
    lay();
    // Again once the pictures and the fonts have their sizes.
    void Promise.all([document.fonts.ready, ...[...pages.querySelectorAll('img')].map((img) => img.decode().catch(() => {}))]).then(lay);
    return () => void (off = true);
  }, [css, html, foot, host, lines, lessonPages]);
  return <div ref={ref} className="sh-worksheets" style={{ ['--sheet-zoom' as string]: scale }} onClick={(e) => {
    const page = (e.nativeEvent.composedPath() as HTMLElement[]).find((x) => x instanceof HTMLElement && !!x.dataset.task);
    if (page) (e.stopPropagation(), onPick(page.dataset.task ?? ''));
  }} />;
}
const PAGES_CSS = `.ws-pages { zoom: var(--sheet-zoom, 1); width: var(--pw); margin: 0 auto; } .page { margin: 28px 0 0 !important; box-shadow: 0 8px 26px rgba(0, 0, 0, .14); cursor: pointer; } .page.land { zoom: calc(210 / 297); }`;

export type Zoom = 'width' | 'page';
// A paper break drawn on the page: where a column or page ends early, with the space after it shaded.
type Mark = { key: string; kind: PaperBreak | null; left: number; top: number; width: number; height: number; note: string; title: string };
type Placed = { slot: number; top: number; h: number; gap: number };
export function SheetView({ parts, blocks, after, zoom = 'width', focus, onMove, onBlank, onBreak, onPlace }: { onPlace?: (id: string, place: PlaceChoice['on']) => void; parts: SheetParts; blocks: SheetBlock[]; after?: ReactNode; zoom?: Zoom; focus?: string; onMove?: (id: string, before: string | null) => void; onBlank?: () => void; onBreak?: (id: string, kind: PaperBreak | null) => void }) {
  const css = useShadowCss(parts.css);
  // Young learner pages say “(continued)” after a split exercise's line; the others “(cont.)” after its number.
  const young = parts.css.includes('.ex-cont {');
  // Where things go on the page: the same numbers as the print (sheetLayout in worksheetHtml.ts).
  const L = parts.layout ?? COZY;
  const G = useMemo(() => {
    const side = L.side * MM, gap = L.gap * MM;
    const colW = (PAGE.w - 2 * side - (L.cols - 1) * gap) / L.cols;
    // Each column is laid out as if it were a page of its own (its "slot"), then drawn where it is. A page has
    // a slot for each column; a wide task (a board, a grid) has one across the page, and what follows it has
    // columns under it. The slots are made as the tasks are laid out.
    const firstTop = (L.band + L.pad) * MM, laterTop = L.side * MM, pageBottom = PAGE.h - L.foot * MM, fullW = PAGE.w - 2 * side;
    // The header band is on the first page only.
    const topOf = (page: number) => (page ? laterTop : firstTop);
    const slots: { page: number; x: number; w: number; top: number; bottom: number }[] = [];
    const add = (page: number, wide: boolean, top = topOf(page)) => {
      if (wide) slots.push({ page, x: side, w: fullW, top, bottom: pageBottom });
      else for (let c = 0; c < L.cols; c++) slots.push({ page, x: side + c * (colW + gap), w: colW, top, bottom: pageBottom });
    };
    const at = (s: number) => { while (slots.length <= s) add(slots.length ? slots[slots.length - 1].page + 1 : 0, false); return slots[s]; };
    const top = (s: number) => s * P + at(s).top;
    const bottom = (s: number) => s * P + at(s).bottom;
    const page = (s: number) => at(s).page;
    const dy = (s: number) => (page(s) - s) * P;
    const dx = (s: number) => at(s).x;
    return {
      cols: L.cols, colW, fullW, top, bottom, page, dy, dx, inner: pageBottom - firstTop, unitGap: L.unitGap * MM, sectionGap: L.sectionGap * MM,
      width: (s: number) => at(s).w,
      part: (s: number) => at(s).top > topOf(at(s).page),
      reset: () => void (slots.length = 0),
      /** The first slot of the page after slot s's. */
      nextPage: (s: number, wide = false) => { const pg = page(s); let k = s; while (k < slots.length && slots[k].page === pg) k++; if (k === slots.length) add(pg + 1, wide); return k; },
      /** Under what is in the slots up to s: y from the top of the page. Nothing is in the slots after s. */
      under: (s: number, y: number, wide: boolean) => { const pg = page(s); slots.length = s + 1; add(pg, wide, y); return s + 1; },
      /** The page of slot s, empty, as one wide slot. */
      makeWide: (s: number) => { const pg = page(s); while (s > 0 && page(s - 1) === pg) s--; slots.length = s; add(pg, true); return s; },
    };
  }, [L.cols, L.side, L.gap, L.band, L.pad, L.foot, L.unitGap, L.sectionGap]);
  // Moving a task on the page: drag its six-dot handle in the margin (or use the arrow keys on it).
  const [drag, setDrag] = useState<string | null>(null);
  const [drop, setDrop] = useState<number | null>(null); // the block it goes before (blocks.length: at the end)
  const moveTo = (id: string, at: number) => {
    const from = blocks.findIndex((b) => b.id === id);
    if (from < 0 || at === from || at === from + 1) return;
    onMove?.(id, blocks[at]?.id ?? null);
  };
  const host = useRef<HTMLDivElement>(null);
  const ghosts = useRef<HTMLDivElement>(null);
  const afterRef = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState(1);
  const [marks, setMarks] = useState<Mark[]>([]);
  // While a task is edited, the page it is on stretches to fit the editor; the rest keep their size.
  const [stretch, setStretch] = useState<{ page: number; extra: number }>({ page: -1, extra: 0 });
  // On a narrower screen the page is shown smaller, never cut off. (A transform, so the layout,
  // which is measured in the page's own size, stays the same.)
  const desk = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = desk.current;
    if (!el) return;
    // Fit the width of the panel, or a whole page in its height.
    const fit = () => {
      const w = (el.clientWidth - 32) / PAGE.w;
      const h = (el.clientHeight - 32) / PAGE.h;
      setScale(Math.max(0.25, Math.min(1.6, zoom === 'page' ? Math.min(w, h) : w)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [zoom]);
  // A task chosen somewhere else (the task list) is brought into view on the page.
  useEffect(() => {
    if (!focus || anchor.current) return;
    const t = window.setTimeout(() => {
      const el = host.current?.querySelector<HTMLElement>(`[data-b="${CSS.escape(focus)}"]`);
      const d = desk.current;
      if (!el || !d) return;
      const r = el.getBoundingClientRect();
      const dr = d.getBoundingClientRect();
      if (r.top < dr.top + 8 || r.top > dr.bottom - 80) d.scrollTo({ top: d.scrollTop + r.top - dr.top - 24, behavior: 'smooth' });
    }, 120);
    return () => window.clearTimeout(t);
  }, [focus]);
  // The task you click stays where it was on screen while the page around it settles: the one you
  // leave shrinks back to its printed size, which would otherwise move everything below it.
  const anchor = useRef<{ id: string; top: number } | null>(null);
  const keep = (id: string) => {
    const el = host.current?.querySelector<HTMLElement>(`[data-b="${CSS.escape(id)}"]`);
    if (el) anchor.current = { id, top: el.getBoundingClientRect().top };
  };
  const settle = () => {
    const a = anchor.current;
    const el = a && host.current?.querySelector<HTMLElement>(`[data-b="${CSS.escape(a.id)}"]`);
    if (!a || !el) return;
    const d = el.getBoundingClientRect().top - a.top;
    if (Math.abs(d) < 2) return;
    let sc: HTMLElement | null = host.current!.parentElement;
    while (sc && !(sc.scrollHeight > sc.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
    if (sc) sc.scrollTop += d;
    else window.scrollBy(0, d);
  };
  // The print engine's drawing of a block, inside its shadow root.
  const pieceOf = (k: HTMLElement) => k.querySelector<HTMLElement>(':scope > .sh-hit > div')?.shadowRoot ?? null;
  // Push the parts of a long block that would cross the end of a column to the top of the next one.
  // Returns the block's new height. Parts are the exercise's paragraphs, boxes and sub-tasks' parts; one
  // taller than a column runs on, as it does on paper.
  const breakInside = (k: HTMLElement, at: number, slot: number, wide = false) => {
    const root = pieceOf(k);
    if (!root) return k.offsetHeight;
    const parts = [...root.querySelectorAll<HTMLElement>('.ex-body > *, .subex > .subex-h, .subex-b > *')].filter((e) => !e.querySelector('.subex-h, .subex-b > *'));
    const box = () => k.getBoundingClientRect();
    const ratio = box().height / Math.max(1, k.offsetHeight) || 1;
    let s = slot;
    // A wide task goes on across the next page; another in the next column.
    const after = (n: number) => (wide ? G.nextPage(n, true) : n + 1);
    for (const e of parts) {
      const r = e.getBoundingClientRect();
      const top = at + (r.top - box().top) / ratio;
      const bottom = top + r.height / ratio;
      while (top >= G.bottom(s)) s = after(s);
      // A page break in the task starts a new page, too.
      const forced = e.previousElementSibling?.classList.contains('ws-pb');
      const to = forced ? G.nextPage(s, wide) : after(s);
      if ((forced || bottom > G.bottom(s)) && top > G.top(s) + 1) {
        // As on paper, the rest starts under the exercise's own line again, marked as continued.
        const head = root.querySelector<HTMLElement>('.ex-head');
        const again = head ? (head.cloneNode(true) as HTMLElement) : null;
        if (again && e.parentElement) {
          const n = again.querySelector('.ex-n');
          const label = again.querySelector('.ex-text');
          if (young && label) label.insertAdjacentHTML('beforeend', '<small class="ex-cont"> (continued)</small>');
          else if (n) n.textContent = (n.textContent ?? '') + ' (cont.)';
          again.setAttribute('data-sh-push', 'clone');
          again.style.marginLeft = `${-(r.left - box().left) / ratio}px`;
          e.parentElement.insertBefore(again, e);
          again.style.marginTop = `${G.top(to) - top}px`;
        } else {
          e.style.marginTop = `${(parseFloat(getComputedStyle(e).marginTop) || 0) + G.top(to) - top}px`;
          e.setAttribute('data-sh-push', '');
        }
        s = to;
      }
    }
    return k.offsetHeight;
  };
  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const lay = () => {
      const kids = [...el.querySelectorAll<HTMLElement>(':scope > .sh-block')];
      G.reset();
      // Undo the page breaks made inside long tasks last time, so their heights are their own again.
      kids.forEach((k) => pieceOf(k)?.querySelectorAll<HTMLElement>('[data-sh-push]').forEach((e) => {
        if (e.getAttribute('data-sh-push') === 'clone') return void e.remove();
        e.style.marginTop = '';
        e.removeAttribute('data-sh-push');
      }));
      // Paper breaks, as the print has them: a break on a task that follows a heading comes before the
      // heading, which always goes with its task.
      const brk = kids.map(() => null as PaperBreak | null);
      blocks.forEach((b, i) => {
        if (!b.breakBefore || b.heading) return;
        brk[i > 0 && blocks[i - 1]?.heading ? i - 1 : i] = b.breakBefore;
      });
      // A wide task (a board, a grid, a table) takes the full width of its page, also in Dense, and it is
      // made to fit the page, never cut: the same as the print.
      const wide = kids.map((k) => G.cols > 1 && !!pieceOf(k)?.querySelector('[data-wide]'));
      const across = kids.map((_, i) => wide[i] || (!!blocks[i]?.heading && !!wide[i + 1]));
      kids.forEach((k, i) => {
        k.style.width = `${across[i] ? G.fullW : G.colW}px`;
        const root = pieceOf(k);
        const unit = root?.querySelector<HTMLElement>('.unit');
        if (unit) fitActivity(unit, unit.hasAttribute('data-flow') ? null : () => unit.offsetHeight <= G.inner);
      });
      // The slots of the page of slot s, up to s, with something in them. A long task from the page before that
      // goes on here counts too.
      const onPage = (s: number) => {
        const all: number[] = [];
        for (let k = s; k >= 0 && G.page(k) === G.page(s); k--) if (used(k)) all.push(k);
        return all;
      };
      const pageUsed = (s: number) => onPage(s).length > 0;
      // Where the tasks above end on the page of slot s, from the top of the page.
      const endOn = (s: number) => Math.max(0, ...onPage(s).flatMap((k) => placed.filter((p) => p.slot === k || (p.slot < k && p.top + p.h > G.top(k))).map((p) => Math.min(p.top + p.h + p.gap, G.bottom(k)) - k * P)));
      let wideNow = false;
      const placed: Placed[] = [];
      const left: { slot: number; kind: PaperBreak | null; to: number; at: number }[] = []; // columns ended early
      const noop: { at: number; kind: PaperBreak }[] = []; // breaks with nothing before them
      let slot = 0;
      let y = G.top(0); // where the next block can start
      let filled = false; // an exercise (not only a heading) is in this column already
      let st = { page: -1, extra: 0 };
      const used = (s: number) => placed.some((p) => p.slot === s || (p.slot < s && p.top + p.h > G.top(s)));
      const leave = (kind: PaperBreak | null, to: number, at: number) => {
        // A page break is drawn in the last column with something in it.
        let s = slot;
        while (kind && s > 0 && G.page(s - 1) === G.page(slot) && !used(s)) s--;
        const had = left.find((l) => l.slot === s);
        if (!had) left.push({ slot: s, kind, to, at });
        else if (kind) Object.assign(had, { kind, to, at });
        slot = to;
        y = G.top(slot);
        filled = false;
      };
      kids.forEach((k, i) => {
        // The task being edited is laid out at its printed height, so the pages break as they print.
        const m = k.querySelector<HTMLElement>(':scope > .sh-measure');
        let h = m ? m.offsetHeight : k.offsetHeight;
        const heading = k.classList.contains('is-heading');
        const gap = heading ? G.sectionGap : G.unitGap;
        const b = brk[i];
        const nextPage = (kind: PaperBreak | null) => leave(kind, G.nextPage(slot), i);
        if (b) {
          if (b === 'page' || G.cols === 1 || wideNow) {
            if (pageUsed(slot)) (nextPage(b), (wideNow = false));
            else noop.push({ at: i, kind: b });
          } else if (used(slot)) leave(b, slot + 1, i);
          else noop.push({ at: i, kind: b });
        }
        // A wide task goes across the page: under what is there if it fits, else on a page of its own. What
        // follows goes on in columns under it.
        const toWide = (on: boolean) => {
          if (pageUsed(slot)) {
            const end = endOn(slot);
            let last = slot;
            while (last > 0 && !used(last)) last--;
            if (G.bottom(slot) - slot * P - end < PART_PAGE_MM * MM) (leave(null, G.nextPage(slot), i), on && (slot = G.makeWide(slot)));
            else slot = G.under(last, end, on);
          } else if (on) slot = G.makeWide(slot);
          y = G.top(slot);
          filled = false;
          wideNow = on;
        };
        if (across[i] !== wideNow) toWide(across[i]);
        // A section heading goes with the task after it.
        const next = kids[i + 1];
        const nextH = heading && next ? (next.querySelector<HTMLElement>(':scope > .sh-measure')?.offsetHeight ?? next.offsetHeight) + G.unitGap : 0;
        const needs = h + gap + (nextH <= G.inner ? nextH : 0);
        // As on paper: what doesn't fit moves to the next column, unless only headings are above it
        // there, when it runs on from here.
        if (y < G.top(slot)) y = G.top(slot);
        const room = () => y + needs - gap <= G.bottom(slot) + 1;
        if (filled && !room()) { leave(null, slot + 1, i); if (wideNow) slot = G.makeWide(slot); }
        // Only a part of a page, and it doesn't fit there: the next page.
        if (!filled && G.part(slot) && !room()) { leave(null, G.nextPage(slot), i); if (wideNow) (slot = G.makeWide(slot), y = G.top(slot)); }
        if (!heading) filled = true;
        const at = y;
        if (m) {
          // The task being edited: its page grows to hold the whole editor, so nothing of the next
          // page is drawn over it. A task longer than a page ends that page.
          const fits = at + h <= G.bottom(slot);
          st = { page: G.page(slot), extra: G.cols === 1 ? Math.max(0, fits ? k.offsetHeight - h : at + k.offsetHeight - G.bottom(slot)) : 0 };
          placed.push({ slot, top: at, h, gap });
          y = fits ? at + h + gap : G.bottom(slot);
          return;
        }
        // A task longer than the room left: as on paper, it goes on at the top of the next column,
        // broken between its paragraphs, never under the footer or the next page's band.
        if (at + h > G.bottom(slot) || pieceOf(k)?.querySelector('.ex-body > .ws-pb')) h = breakInside(k, at, slot, wideNow);
        placed.push({ slot, top: at, h, gap });
        y = at + h + gap;
        while (y > G.bottom(slot) + gap) ((slot = wideNow ? G.nextPage(slot, true) : slot + 1), (filled = true));
      });
      // Share out: a column that ended early with 30 mm or less left shares the space between the
      // tasks and headings in it (each gap 8 mm more at most). Never inside a task, never the last column.
      const shift = placed.map(() => 0);
      const shared: Record<number, number> = {};
      for (const l of left) {
        const s = l.slot;
        const overlap = placed.filter((p) => p.slot <= s && p.top + p.h > G.top(s) - 1);
        if (!overlap.length) continue;
        const blank = G.bottom(s) - Math.max(...overlap.map((p) => Math.min(p.top + p.h + p.gap, G.bottom(s))));
        if (blank <= 0.5 || blank > SHARE_OUT_MM * MM) continue;
        // The gaps: before each block in the column but the first (or the first too, after the end of a
        // task that runs on from the column before), never after a heading.
        const here = placed.map((_, i) => i).filter((i) => placed[i].slot === s);
        const runsOn = overlap.some((p) => p.slot < s);
        const grow = here.filter((i, n) => (n > 0 || runsOn) && i > 0 && !blocks[i - 1]?.heading);
        if (!grow.length) continue;
        const each = Math.min(SHARE_GAP_MM * MM, blank / grow.length);
        let add = 0;
        for (const i of here) {
          if (grow.includes(i)) add += each;
          shift[i] = add;
        }
        shared[s] = each * grow.length;
      }
      // Draw each block where it goes: its column, its page.
      const extraFor = (s: number) => (G.page(s) > st.page && st.page >= 0 ? st.extra : 0);
      const ghostBox = ghosts.current;
      if (ghostBox) ghostBox.replaceChildren();
      placed.forEach((p, i) => {
        const k = kids[i];
        const top = p.top + shift[i];
        k.style.top = `${top + G.dy(p.slot) + extraFor(p.slot)}px`;
        k.style.left = `${G.dx(p.slot)}px`;
        k.style.width = `${across[i] ? G.fullW : G.colW}px`;
        // With two columns, a task longer than its column goes on at the top of the next one: the rest
        // of it is drawn there.
        const end = top + p.h;
        if (G.cols === 1 || end <= G.bottom(p.slot) + 1) return void (k.style.clipPath = '');
        k.style.clipPath = `inset(-12mm -12mm ${end - G.bottom(p.slot)}px -40mm)`;
        const root = pieceOf(k);
        for (let s = p.slot + 1; root && G.top(s) < end; s++) {
          const g = document.createElement('div');
          g.className = 'sh-ghost';
          g.setAttribute('aria-hidden', 'true');
          g.style.cssText = `top:${top + G.dy(s) + extraFor(s)}px;left:${G.dx(s)}px;width:${G.width(s)}px;height:${p.h}px;clip-path:inset(${G.top(s) - top}px 0 ${Math.max(0, end - G.bottom(s))}px 0)`;
          g.attachShadow({ mode: 'open' }).innerHTML = root.innerHTML;
          g.addEventListener('click', () => k.querySelector<HTMLElement>(':scope > .sh-hit')?.click());
          ghostBox?.appendChild(g);
        }
      });
      // Where the lesson ends, and the add button under it.
      const last = placed.length ? placed[placed.length - 1] : null;
      const endSlot = last ? Math.max(last.slot, slot) : 0;
      const endY = last ? y : G.top(0);
      if (afterRef.current) {
        const s = endY > G.bottom(endSlot) - 11 * MM ? endSlot + 1 : endSlot;
        afterRef.current.style.top = `${(s === endSlot ? endY : G.top(s)) + G.dy(s) + extraFor(s)}px`;
        afterRef.current.style.left = `${G.dx(s)}px`;
        afterRef.current.style.width = `${G.colW}px`;
      }
      const endPage = G.page(endY > G.bottom(endSlot) - 11 * MM ? endSlot + 1 : endSlot);
      // The breaks, drawn: a dashed line across the column where it ends, and the space after it
      // shaded. Not printed. A page break shades the rest of its page.
      const next: Mark[] = [];
      for (const l of left) {
        if (!l.kind) continue;
        const ends = placed.filter((p, i) => p.slot <= l.slot && p.top + p.h > G.top(l.slot) - 1 && i < l.at).map((p) => p.top + p.h);
        const moved = placed.map((p, i) => ({ p, i })).filter(({ p, i }) => p.slot === l.slot && i < l.at).map(({ p, i }) => p.top + p.h + shift[i]);
        const at = Math.min(G.bottom(l.slot), Math.max(G.top(l.slot), ...ends, ...moved) + Math.max(G.unitGap, 6 * MM));
        const s = l.slot;
        const sh = shared[s];
        const room = G.bottom(s) - at;
        const where = l.kind === 'page' || G.cols === 1 ? 'a new page' : 'the next column';
        next.push({ key: `b${l.at}`, kind: l.kind, left: G.dx(s), top: at + G.dy(s) + extraFor(s), width: G.width(s), height: room, note: room > 12 * MM ? `Not printed · what comes next starts ${where}` : '', title: sh ? `Not printed. ${Math.round(sh / MM)} mm shared out between the tasks above.` : `Not printed. What comes next starts ${where}.` });
        for (let e = s + 1; e < l.to; e++) next.push({ key: `b${l.at}-${e}`, kind: null, left: G.dx(e), top: G.top(e) + G.dy(e) + extraFor(e), width: G.width(e), height: G.bottom(e) - G.top(e), note: '', title: '' });
      }
      for (const n of noop) {
        const p = placed[n.at];
        if (!p) continue;
        next.push({ key: `n${n.at}`, kind: n.kind, left: G.dx(p.slot), top: p.top + shift[n.at] + G.dy(p.slot) + extraFor(p.slot) - 4 * MM, width: G.colW, height: 0, note: '', title: 'Nothing comes before it here, so this break changes nothing.' });
      }
      const pagesNow = Math.max(endPage, last ? G.page(last.slot) : 0) + 1;
      setPages((n) => (n === pagesNow ? n : pagesNow));
      setStretch((o) => (o.page === st.page && Math.abs(o.extra - st.extra) < 1 ? o : st));
      setMarks((o) => (JSON.stringify(o) === JSON.stringify(next) ? o : next));
      requestAnimationFrame(settle);
    };
    lay();
    const ro = new ResizeObserver(lay);
    [...el.children].forEach((c) => ro.observe(c));
    el.querySelectorAll('.sh-measure').forEach((c) => ro.observe(c));
    // Stop holding the clicked task in place once the page has settled.
    const done = window.setTimeout(() => (anchor.current = null), 1500);
    return () => (ro.disconnect(), window.clearTimeout(done));
  }, [G, blocks.map((b) => b.id + (b.html?.length ?? 0) + (b.breakBefore ?? '') + (b.heading ? 'h' : '')).join()]); // eslint-disable-line react-hooks/exhaustive-deps

  // Right-click a task on the page: start it in the next column or on a new page, or take its break away.
  // On a heading, the break is the task's after it.
  const breakMenu = (e: React.MouseEvent, i: number) => {
    if (!onBreak) return;
    const j = blocks[i]?.heading ? i + 1 : i;
    const b = blocks[j];
    if (!b || b.heading || !b.onClick) return;
    const now = b.breakBefore ?? null;
    openMenu(e, [
      { label: 'Start in the next column', icon: now === 'column' ? 'check' : 'columnBreak', hint: keyLabel('Mod+Shift+Enter'), onClick: () => onBreak(b.id, now === 'column' ? null : 'column') },
      { label: 'Start on a new page', icon: now === 'page' ? 'check' : 'pageBreak', hint: keyLabel('Mod+Enter'), onClick: () => onBreak(b.id, now === 'page' ? null : 'page') },
      ...(now ? (['sep', { label: 'Remove break', icon: 'trash', onClick: () => onBreak(b.id, null) }] as MenuItem[]) : []),
      ...(b.place && !b.place.cut && onPlace ? (['sep', { label: placeLabel(b.place.on), icon: b.place.on === 'sheet' ? 'back' : 'page', onClick: () => onPlace(b.id, b.place!.on === 'sheet' ? 'lesson' : 'sheet') }] as MenuItem[]) : []),
    ]);
  };

  return (
    <div className="sh-desk" ref={desk} onClick={(e) => onBlank && !(e.target as HTMLElement).closest('.sh-block, .sh-after, .sh-ghost, button, a, input, select, textarea') && onBlank()}>
      <div className="sh-fit" style={{ width: PAGE.w * scale, height: (pages * P - PAGE.gap + stretch.extra) * scale }}>
      <div className="sh-paper" style={{ width: PAGE.w, height: pages * P - PAGE.gap + stretch.extra, transform: scale !== 1 ? `scale(${scale})` : undefined, ['--k' as string]: scale }}>
        {Array.from({ length: pages }, (_, i) => (
          <div key={i} className={'sh-sheet' + (i === stretch.page && stretch.extra > 0 ? ' stretched' : '')} style={{ top: i * P + (i > stretch.page ? stretch.extra : 0), height: PAGE.h + (i === stretch.page ? stretch.extra : 0) }} aria-hidden="true">
            {i === 0 && <Piece css={css} html={parts.band} />}
            <Piece css={css} className="sh-pagefoot" html={parts.foot.replace('<span class="pn"></span>', `<span class="pn">${i + 1}</span>`)} />
          </div>
        ))}
        {marks.map((m) => (
          <div key={m.key} className={'sh-break' + (m.kind ? '' : ' rest')} style={{ left: m.left, top: m.top, width: m.width, height: m.height }} title={m.title || undefined}>
            {m.kind && (
              <span className="sh-break-chip">
                <UiIcon name={m.kind === 'column' ? 'columnBreak' : 'pageBreak'} size={16} />
                {m.kind === 'column' ? 'Column break' : 'Page break'}
              </span>
            )}
            {m.note && <span className="sh-break-note">{m.note}</span>}
          </div>
        ))}
        <div className="sh-ghosts" ref={ghosts} />
        <div className="sh-flow" ref={host}>
          {blocks.map((b, i) => (
            <div
              key={b.id}
              data-b={b.id}
              className={'sh-block' + (b.on ? ' on' : '') + (b.heading ? ' is-heading' : '') + (b.onClick ? ' pick' : '')}
              style={{ width: G.colW }}
              onContextMenu={onBreak ? (e) => breakMenu(e, i) : undefined}
              data-drop={drag && drop === i ? 'before' : drag && drop === blocks.length && i === blocks.length - 1 ? 'after' : undefined}
              data-dragging={drag === b.id ? '' : undefined}
            >
              {(onMove || b.onDelete) && (
                <span className="sh-tools">
                  {onMove && (
                    <button
                      type="button"
                      className="sh-grip"
                      aria-label={`Move ${b.title || 'task'}`}
                      onPointerDown={(e) => {
                        // Our own pointer drag, so it works with a mouse, a pen and a finger.
                        if (e.button !== 0) return;
                        e.preventDefault();
                        const id = b.id;
                        const y0 = e.clientY;
                        let at: number | null = null;
                        let moved = false;
                        const move = (ev: PointerEvent) => {
                          if (!moved && Math.abs(ev.clientY - y0) < 4) return;
                          moved = true;
                          setDrag(id);
                          // The column under the pointer, then the block whose middle is below it.
                          const kids = [...(host.current?.querySelectorAll<HTMLElement>(':scope > .sh-block') ?? [])].map((k, n) => ({ n, r: k.getBoundingClientRect() }));
                          const col = kids.filter(({ r }) => ev.clientX >= r.left - 20 && ev.clientX <= r.right + 20);
                          const list = col.length ? col : kids;
                          const hit = list.find(({ r }) => ev.clientY < r.top + r.height / 2);
                          at = hit ? hit.n : list.length ? list[list.length - 1].n + 1 : kids.length;
                          setDrop(at);
                        };
                        const up = () => {
                          window.removeEventListener('pointermove', move);
                          window.removeEventListener('pointerup', up);
                          window.removeEventListener('pointercancel', up);
                          if (moved && at !== null) moveTo(id, at);
                          setDrag(null);
                          setDrop(null);
                        };
                        window.addEventListener('pointermove', move);
                        window.addEventListener('pointerup', up);
                        window.addEventListener('pointercancel', up);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowUp' && i > 0) (e.preventDefault(), moveTo(b.id, i - 1));
                        if (e.key === 'ArrowDown' && i < blocks.length - 1) (e.preventDefault(), moveTo(b.id, i + 2));
                      }}
                    >
                      {DOTS}
                    </button>
                  )}
                  {b.onDelete && (
                    <button type="button" className="sh-del" aria-label={b.deleteLabel ?? 'Delete this task'} data-tip={b.deleteLabel ?? 'Delete this task'} onClick={b.onDelete}>
                      <UiIcon name="trash" />
                    </button>
                  )}
                </span>
              )}
              <div
                className="sh-hit"
                onClick={b.onClick ? () => (keep(b.id), b.onClick?.()) : undefined}
                onKeyDown={b.onClick ? (e) => e.key === 'Enter' && e.target === e.currentTarget && (keep(b.id), b.onClick?.()) : undefined}
                role={b.onClick ? 'button' : undefined}
                tabIndex={b.onClick ? 0 : undefined}
                aria-label={b.onClick ? b.label ?? 'Edit this task' : undefined}
              >
                {b.html !== undefined ? <Piece css={css} html={b.html} /> : b.node}
              </div>
              {b.measure !== undefined && <Piece css={css} className="sh-measure" html={b.measure} />}
              {b.note && <span className="sh-note">{b.note}</span>}
            </div>
          ))}
          {after && <div className="sh-after" ref={afterRef}>{after}</div>}
        </div>
      </div>
      </div>
      {parts.worksheets && <WorksheetPages css={css} html={parts.worksheets} foot={parts.foot} scale={scale} host={host} lessonPages={pages} lines={blocks.map((b) => (b.html?.includes('ws-ref-each') || b.html?.includes('ab-page') ? b.html : '')).join('')} onPick={(id) => blocks.find((b) => b.id === id)?.onClick?.()} />}
    </div>
  );
}

// How the task being edited looks on paper: its gaps, its writing space and an instruction for paper.
export type Paper = { place?: 'lesson' | 'sheet' | null; gap?: 'fit' | 'short' | 'medium' | 'long'; lines?: number | null; instr?: string; instrDoc?: JSONContent | null; show?: 'both' | 'paper' | 'screen'; icon?: YoungAction | 'same' | 'none' };
/** Where a communicative activity prints: in the lesson, or on a worksheet of its own. */
export function PlaceControl({ choice, onPlace }: { choice: PlaceChoice; onPlace: (place: PlaceChoice['on']) => void }) {
  if (choice.cut) return <p className="sh-pb-place">This one is cut out, so it prints on its own worksheet.</p>;
  return (
    <div className="sh-pb-place">
      <span>{choice.on === 'sheet' ? 'Prints on its own worksheet.' : choice.tight ? 'Prints in the lesson. This board has more room on a worksheet.' : 'Prints in the lesson.'}</span>
      <button type="button" className="btn small-btn" onClick={() => onPlace(choice.on === 'sheet' ? 'lesson' : 'sheet')}>{placeLabel(choice.on)}</button>
    </div>
  );
}

export function PaperBar({ look, onChange, gaps, writing, online, content, onPlace, young = false }: { content?: JSONContent | null; onPlace: (place: PlaceChoice['on']) => void; look: Paper; onChange: (p: Paper) => void; gaps: boolean; writing: boolean; online: string[]; young?: boolean }) {
  const set = (p: Partial<Paper>) => onChange({ ...look, ...p });
  const choice = placeChoice(content, look.place);
  return (
    <div className="sh-paperbar" aria-label="On paper">
      <b className="sh-pb-k">On paper</b>
      <label className="sh-pb-f">
        <span>Show it</span>
        <NSelect value={look.show ?? 'both'} onChange={(e) => set({ show: e.target.value as Paper['show'] })}>
          <option value="both">On paper and on screen</option>
          <option value="paper">Only on paper</option>
          <option value="screen">Only on screen</option>
        </NSelect>
      </label>
      {young && (
        <label className="sh-pb-f">
          <span>Print icon</span>
          <NSelect value={look.icon ?? 'same'} onChange={(e) => set({ icon: e.target.value as Paper['icon'] })}>
            <option value="same">Same as on screen</option>
            <option value="none">No icon</option>
            {YOUNG_ICONS.map((icon) => <option key={icon.id} value={icon.id}>{icon.label}</option>)}
          </NSelect>
        </label>
      )}
      {gaps && (
        <label className="sh-pb-f">
          <span>Gaps</span>
          <NSelect value={look.gap ?? 'fit'} onChange={(e) => set({ gap: e.target.value as Paper['gap'] })}>
            <option value="fit">Fit the answer</option>
            <option value="short">Short</option>
            <option value="medium">Medium</option>
            <option value="long">Long</option>
          </NSelect>
        </label>
      )}
      {writing && (
        <label className="sh-pb-f">
          <span>Writing space</span>
          <NSelect value={look.lines === undefined || look.lines === null ? 'auto' : String(look.lines)} onChange={(e) => set({ lines: e.target.value === 'auto' ? null : Number(e.target.value) })}>
            <option value="auto">Lines for the word count</option>
            <option value="0">No lines</option>
            {[4, 6, 8, 10, 12, 16, 20].map((n) => (
              <option key={n} value={n}>
                {n} lines
              </option>
            ))}
          </NSelect>
        </label>
      )}
      {choice && <PlaceControl choice={choice} onPlace={onPlace} />}
      {/* A different instruction on paper is written with the task, under its screen instruction. */}
      {online.length > 0 && <span className="sh-pb-online">Online only, not printed: {online.join(', ')}</span>}
    </div>
  );
}
