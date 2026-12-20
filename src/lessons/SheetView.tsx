import type { JSONContent } from '@tiptap/react';
import { NSelect } from '../components/Select';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { UiIcon } from '../components/UiIcon';
import { DOTS } from '../editor/nodes';
import { YOUNG_ICONS, type YoungAction } from './young';

// Worksheet view of a lesson: the same tasks, on A4 pages, one column, in the printed house style
// (see "How printed worksheets look" in CLAUDE.md). Every task you are not editing is drawn by the
// print engine itself, so the page is what prints. The task you are editing is edited right there on
// the page. A task never splits across two pages: when it would, it moves to the top of the next one,
// and a section heading goes with it. Nothing here is a copy, so the digital lesson is always the same.

const MM = 96 / 25.4;
export const PAGE = { w: 210 * MM, h: 297 * MM, band: 30 * MM, pad: 7 * MM, foot: 14 * MM, side: 13 * MM, gap: 28 };
const P = PAGE.h + PAGE.gap;
const areaTop = (k: number) => k * P + PAGE.band + PAGE.pad;
const areaBottom = (k: number) => k * P + PAGE.h - PAGE.foot;

export type SheetParts = { css: string; band: string; foot: string };
export type SheetBlock = { measure?: string; note?: string; id: string; html?: string; node?: ReactNode; on?: boolean; onClick?: () => void; heading?: boolean; label?: string; onDelete?: () => void; deleteLabel?: string; title?: string };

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
      css
        .replace(/@font-face[^}]*}/g, '')
        .replace(/:root/g, ':host')
        .replace(/@page[^}]*}/g, '')
        .replace(/\bFraunces\b/g, 'WsFraunces')
        .replace(/\bKarla\b/g, 'WsKarla') + '\n:host { display: block; color: var(--ink); font: 10.2pt/1.5 WsFraunces, Georgia, serif; } .unit:last-child:not(.section) { padding-bottom: 0; }'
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

export type Zoom = 'width' | 'page';
export function SheetView({ parts, blocks, after, zoom = 'width', focus, onMove, onBlank }: { parts: SheetParts; blocks: SheetBlock[]; after?: ReactNode; zoom?: Zoom; focus?: string; onMove?: (id: string, before: string | null) => void; onBlank?: () => void }) {
  const css = useShadowCss(parts.css);
  // Moving a task on the page: drag its six-dot handle in the margin (or use the arrow keys on it).
  const [drag, setDrag] = useState<string | null>(null);
  const [drop, setDrop] = useState<number | null>(null); // the block it goes before (blocks.length: at the end)
  const moveTo = (id: string, at: number) => {
    const from = blocks.findIndex((b) => b.id === id);
    if (from < 0 || at === from || at === from + 1) return;
    onMove?.(id, blocks[at]?.id ?? null);
  };
  const host = useRef<HTMLDivElement>(null);
  const [pushes, setPushes] = useState<number[]>([]);
  const [pages, setPages] = useState(1);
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
  const inner = areaBottom(0) - areaTop(0);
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
  // Lay the blocks out page by page from their own heights.
  // The print engine's drawing of a block, inside its shadow root.
  const pieceOf = (k: HTMLElement) => k.querySelector<HTMLElement>(':scope > .sh-hit > div')?.shadowRoot ?? null;
  // Push the parts of a long block that would cross a page edge to the top of the next page. Returns
  // the block's new height. Parts are the exercise's paragraphs, boxes and sub-tasks' parts; one taller
  // than a page runs on, as it does on paper.
  const breakInside = (k: HTMLElement, at: number, page: number) => {
    const root = pieceOf(k);
    if (!root) return k.offsetHeight;
    const parts = [...root.querySelectorAll<HTMLElement>('.ex-body > *, .subex > .subex-h, .subex-b > *')].filter((e) => !e.querySelector('.subex-h, .subex-b > *'));
    const box = () => k.getBoundingClientRect();
    const ratio = box().height / Math.max(1, k.offsetHeight) || 1;
    let pg = page;
    for (const e of parts) {
      const r = e.getBoundingClientRect();
      const top = at + (r.top - box().top) / ratio;
      const bottom = top + r.height / ratio;
      while (top >= areaBottom(pg)) pg++;
      if (bottom > areaBottom(pg) && top > areaTop(pg) + 1) {
        e.style.marginTop = `${(parseFloat(getComputedStyle(e).marginTop) || 0) + areaTop(pg + 1) - top}px`;
        e.setAttribute('data-sh-push', '');
        pg++;
      }
    }
    return k.offsetHeight;
  };
  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const lay = () => {
      const kids = [...el.querySelectorAll<HTMLElement>(':scope > .sh-block')];
      const next: number[] = [];
      let page = 0;
      let y = 0; // where the last block ended
      let st = { page: -1, extra: 0 };
      let filled = false; // a task (not only a heading) is on this page already
      // Undo the page breaks made inside long tasks last time, so their heights are their own again.
      kids.forEach((k) => pieceOf(k)?.querySelectorAll<HTMLElement>('[data-sh-push]').forEach((e) => {
        e.style.marginTop = '';
        e.removeAttribute('data-sh-push');
      }));
      kids.forEach((k, i) => {
        // The task being edited is laid out at its printed height, so the pages break as they print.
        const m = k.querySelector<HTMLElement>(':scope > .sh-measure');
        let h = m ? m.offsetHeight : k.offsetHeight;
        let at = y;
        // A section heading goes with the task after it.
        // (A task taller than a whole page can't go anywhere better: it starts under its heading.)
        const heading = k.classList.contains('is-heading');
        const nextH = kids[i + 1]?.querySelector<HTMLElement>(':scope > .sh-measure')?.offsetHeight ?? kids[i + 1]?.offsetHeight ?? 0;
        const withNext = heading && kids[i + 1] && nextH <= inner ? nextH : 0;
        const needs = Math.min(h, inner) + withNext;
        if (at < areaTop(page)) at = areaTop(page);
        // As on paper: a task that doesn't fit moves to the next page, unless nothing but a heading
        // is above it there and it is taller than a page anyway, when it runs on from here.
        if (at > areaTop(page) && at + needs > areaBottom(page) && (filled || heading || h <= inner)) {
          page++;
          at = areaTop(page);
          filled = false;
        }
        if (!heading) filled = true;
        next.push(at - y);
        if (m) {
          // The task being edited: its page grows to hold the whole editor, so nothing of the next
          // page is drawn over it. A task longer than a page ends that page.
          const fits = at + h <= areaBottom(page);
          st = { page, extra: Math.max(0, fits ? k.offsetHeight - h : at + k.offsetHeight - areaBottom(page)) };
          y = fits ? at + h : areaBottom(page);
          return;
        }
        // A task longer than the room left: as on paper, it goes on at the top of the next page,
        // broken between its paragraphs, never under the footer or the next page's band.
        if (at + h > areaBottom(page)) h = breakInside(k, at, page);
        y = at + h;
        while (y > areaBottom(page)) (page++, (filled = true));
      });
      setPages((n) => (n === page + 1 ? n : page + 1));
      setStretch((o) => (o.page === st.page && Math.abs(o.extra - st.extra) < 1 ? o : st));
      setPushes((old) => (old.length === next.length && old.every((v, i) => Math.abs(v - next[i]) < 1) ? old : next));
      requestAnimationFrame(settle);
    };
    lay();
    const ro = new ResizeObserver(lay);
    [...el.children].forEach((c) => ro.observe(c));
    el.querySelectorAll('.sh-measure').forEach((c) => ro.observe(c));
    // Stop holding the clicked task in place once the page has settled.
    const done = window.setTimeout(() => (anchor.current = null), 1500);
    return () => (ro.disconnect(), window.clearTimeout(done));
  }, [inner, blocks.map((b) => b.id + (b.html?.length ?? 0)).join()]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="sh-desk" ref={desk} onClick={(e) => onBlank && !(e.target as HTMLElement).closest('.sh-block, .sh-after, button, a, input, select, textarea') && onBlank()}>
      <div className="sh-fit" style={{ width: PAGE.w * scale, height: (pages * P - PAGE.gap + stretch.extra) * scale }}>
      <div className="sh-paper" style={{ width: PAGE.w, height: pages * P - PAGE.gap + stretch.extra, transform: scale !== 1 ? `scale(${scale})` : undefined, ['--k' as string]: scale }}>
        {Array.from({ length: pages }, (_, i) => (
          <div key={i} className={'sh-sheet' + (i === stretch.page && stretch.extra > 0 ? ' stretched' : '')} style={{ top: i * P + (i > stretch.page ? stretch.extra : 0), height: PAGE.h + (i === stretch.page ? stretch.extra : 0) }} aria-hidden="true">
            <Piece css={css} html={parts.band} />
            <Piece css={css} className="sh-pagefoot" html={parts.foot.replace('<span class="pn"></span>', `<span class="pn">${i + 1}</span>`)} />
          </div>
        ))}
        <div className="sh-flow" ref={host} style={{ left: PAGE.side, right: PAGE.side }}>
          {blocks.map((b, i) => (
            <div
              key={b.id}
              data-b={b.id}
              className={'sh-block' + (b.on ? ' on' : '') + (b.heading ? ' is-heading' : '') + (b.onClick ? ' pick' : '')}
              style={{ marginTop: pushes[i] ?? (i === 0 ? areaTop(0) : 0) }}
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
                          const kids = [...(host.current?.querySelectorAll<HTMLElement>(':scope > .sh-block') ?? [])];
                          at = kids.length;
                          for (let k = 0; k < kids.length; k++) {
                            const r = kids[k].getBoundingClientRect();
                            if (ev.clientY < r.top + r.height / 2) {
                              at = k;
                              break;
                            }
                          }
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
          {after && <div className="sh-after">{after}</div>}
        </div>
      </div>
      </div>
    </div>
  );
}

// How the task being edited looks on paper: its gaps, its writing space and an instruction for paper.
export type Paper = { gap?: 'fit' | 'short' | 'medium' | 'long'; lines?: number | null; instr?: string; instrDoc?: JSONContent | null; show?: 'both' | 'paper' | 'screen'; icon?: YoungAction | 'same' | 'none' };
export function PaperBar({ look, onChange, gaps, writing, online, young = false }: { look: Paper; onChange: (p: Paper) => void; gaps: boolean; writing: boolean; online: string[]; young?: boolean }) {
  const set = (p: Partial<Paper>) => onChange({ ...look, ...p });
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
      {/* A different instruction on paper is written with the task, under its screen instruction. */}
      {online.length > 0 && <span className="sh-pb-online">Online only, not printed: {online.join(', ')}</span>}
    </div>
  );
}
