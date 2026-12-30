import { onPhone } from '../../lib/useMedia';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { tell } from '../../lib/ask';
import { PAGE_DRAWN, toStack } from '../PdfStack';
import type { PageSize } from '../pdfData';
import { pageNow } from './records';
import { useFonts, type FontFor } from './screenFonts';
import type { Block, EditRun, PageBlocks, PagePicture } from './types';
import type { Draft, TextEditing } from './useTextEditing';

// On the page while Edit text is on: an outline round each block of text and picture, and the block
// being changed, typed in where it stands.

export const LOCKED: Record<Exclude<Block['locked'], ''>, string> = {
  unreadable: 'We can’t tell which letters these are, so you can’t change these words.',
  vertical: 'You can’t change words that run down the page yet.',
  rtl: 'Words written from right to left can’t be changed here yet.',
  script: 'We can’t redraw the joined letters of this script yet, so you can’t change these words.',
  crooked: 'These words are too crooked to change. Use Clean up a scan first.',
  photo: 'These words are on a photo, so covering them would show. Add a text box on top instead.',
};
/** How far left of the words their handle begins, on a phone. */
export const MOVE_AWAY = 70;
const pct = (n: number) => `${n * 100}%`;
const boxAt = (v: Block['view'], pad = 0) => ({ left: pct(v.x), top: pct(v.y), width: pct(v.w), height: pct(v.h), margin: -pad, padding: pad, boxSizing: 'content-box' as const, ...(v.turn ? { transform: `rotate(${v.turn}deg)`, transformOrigin: `${pad}px ${pad}px` } : {}) });

// It lies over the pages, beside the PDF's own editor and not inside it: what is typed, selected or
// deleted here can never reach the boxes and pages in that editor. Its parent is the scrolling page area.
export function TextLayer({ te, pages, active }: { te: TextEditing; pages: PageSize[]; active: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at0, setAt] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const on = active || !!te.ghost;
  useEffect(() => {
    const host = ref.current?.parentElement, stack = host?.querySelector<HTMLElement>('.pdf-stack');
    if (!on || !host || !stack) return setAt(null);
    const f = () => { const a = stack.getBoundingClientRect(), b = host.getBoundingClientRect(), n = { left: a.left - b.left + host.scrollLeft, top: a.top - b.top + host.scrollTop, width: a.width, height: a.height }; setAt((o) => (o && JSON.stringify(o) === JSON.stringify(n) ? o : n)); };
    f();
    const ro = new ResizeObserver(f);
    ro.observe(stack); ro.observe(host);
    return () => ro.disconnect();
  }, [on, pages]);
  // A click anywhere else on the pages finishes the block.
  const { close } = te;
  useEffect(() => {
    if (!active) return;
    const f = (e: PointerEvent) => { const t = e.target as HTMLElement; if (t.closest('.pdff-page') && !t.closest('.pte-keep') && !t.closest('.pte-open, .pte-pic, .pte-block')) void close(); };
    window.addEventListener('pointerdown', f, true);
    return () => window.removeEventListener('pointerdown', f, true);
  }, [active, close]);
  // The words typed stay until the page itself has been drawn with them.
  const { clearGhost, src } = te;
  useEffect(() => {
    const f = (e: Event) => { const { page, sig } = (e as CustomEvent<{ page: number; sig: string }>).detail; if (sig === pageNow(src, page)) clearGhost(page); };
    window.addEventListener(PAGE_DRAWN, f);
    return () => window.removeEventListener(PAGE_DRAWN, f);
  }, [src]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = !at0 ? [] : active ? te.near : te.ghost ? [te.ghost.page] : [], width = at0?.width ?? 0;
  return (
    <div ref={ref} className="pte-layer" style={at0 ?? { display: 'none' }}>
      {shown.map((n) => {
        const pg = te.pages[n], at = toStack(pages, n, 0, 0), wide = (width * at.pageW) / 100;
        if (!pg) return null;
        return (
          <div key={n} className="pte-page" style={{ left: `${at.pageLeft}%`, width: `${at.pageW}%`, top: `${at.top}%`, height: `${at.pageH}%` }}>
            {active && <Outlines te={te} pg={pg} px={wide / pg.width} />}
            {te.ghost?.page === n && <Words key="ghost" te={te} pg={pg} block={te.ghost.block} draft={te.ghost.draft} grow={te.ghost.made} px={wide / pg.width} />}
            {active && te.chosen?.page === n && te.block && te.draft && <Words key={te.block.id} te={te} pg={pg} block={te.block} draft={te.draft} grow={te.made} px={wide / pg.width} live />}
          </div>
        );
      })}
    </div>
  );
}

function Outlines({ te, pg, px }: { te: TextEditing; pg: PageBlocks; px: number }) {
  return (
    <>
      {pg.pictures.filter((p) => pg.kind !== 'scan' && !(p.view.w > 0.9 && p.view.h > 0.9)).map((p) =>
        te.chosen?.id === p.id ? <Picture key={p.id} te={te} p={p} page={pg.page} px={px} /> : (
          <button key={p.id} type="button" className={'pte-block pic' + (p.locked ? ' locked' : '')} style={boxAt(p.view)} aria-label="Picture" data-tip={p.locked ? 'This picture can’t be changed here' : 'Click to move, resize or replace this picture'} onClick={() => (p.locked ? void tell('This picture is turned or part of the page, so you can’t change it here. You can still add a box on top of the picture.') : void te.choosePicture(pg.page, p))} />
        ))}
      {pg.blocks.filter((b) => b.id !== te.chosen?.id).map((b) => {
        const who = te.others[b.id], unsure = !!b.scan?.unsure && !b.scanEdit, crowded = (b.edit || b.scanEdit) && b.clash ? CLASH[b.clash] : '', why = b.locked ? LOCKED[b.locked] : who ? `${who} is changing these words` : '';
        return (
          <button key={b.id} type="button" className={'pte-block' + (b.locked ? ' locked' : '') + (who ? ' busy' : '') + (crowded ? ' crowded' : b.edit || b.scanEdit ? ' changed' : unsure ? ' unsure' : '') + (te.looking === b.id ? ' looking' : '')} style={boxAt(b.view, 3)} data-block={b.id} aria-label={b.locked === 'unreadable' ? 'Words that can’t be changed' : `${b.locked ? 'Words that can’t be changed' : 'Change these words'}: ${b.text.replace(/\u00ad/g, '').replace(/\ufffc/g, ' … ').slice(0, 60)}`} data-tip={why || (crowded ? `${crowded} Click to correct the text` : unsure ? 'We aren’t sure we read these words right. Click to check or change the words' : 'Click to change these words')} onClick={(e) => { tapped = onPhone() ? [e.clientX, e.clientY] : null; return (why ? void tell(who && !b.locked ? `${who} is changing these words now. Try again in a moment.` : why) : void te.open(pg.page, b)); }}>
            {who && <span className="pte-who">{who}</span>}
          </button>
        );
      })}
    </>
  );
}

// Dragging, in points along and across the text.
function drag(e: React.PointerEvent, px: number, turn: number, move: (dx: number, dy: number, done: boolean) => void) {
  e.preventDefault();
  e.stopPropagation();
  const x0 = e.clientX, y0 = e.clientY, id = e.pointerId, a = (-turn * Math.PI) / 180;
  const at = (ev: PointerEvent, done: boolean) => { if (ev.pointerId !== id) return; const x = (ev.clientX - x0) / px, y = (ev.clientY - y0) / px; move(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), done); };
  const mv = (ev: PointerEvent) => at(ev, false);
  const up = (ev: PointerEvent) => { if (ev.pointerId !== id) return; window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); at(ev, true); };
  window.addEventListener('pointermove', mv);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
}

// ---- the words, typed in place ------------------------------------------------------------------
export const CLASH = { text: 'The text now covers the words near it.', picture: 'The text now covers a picture.', line: 'The text now covers a line on the page.', box: 'The text no longer fits in its box.', page: 'The text no longer fits on the page.' };

function Words({ te, pg, block: b, draft: d, grow, px, live }: { te: TextEditing; pg: PageBlocks; block: Block; draft: Draft; grow: TextEditing['made']; px: number; live?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const looks = useRef<EditRun[]>([]);
  const te1 = useRef(te);
  te1.current = te;
  const { css, ready } = useFonts(te.src, te.rev, pg.page, b, d.runs, grow?.face);
  const k = px * (d.fit ?? 1), S = b.size * k, L = d.lead * k;
  const width = Math.max((d.width ?? grow?.edit?.w ?? b.width), 6), shift = d.moveX + (grow?.edit ? grow.edit.u - grow.mx : b.edit?.u ?? b.u) - b.u;
  // The page without these words is drawn in a moment. Until then its own letters are the ones to see.
  const [clean, setClean] = useState(!live);
  useEffect(() => {
    if (!live) return;
    const f = (e: Event) => { const { page, sig } = (e as CustomEvent<{ page: number; sig: string }>).detail; if (page === pg.page && sig === pageNow(te.src, page)) setClean(true); };
    window.addEventListener(PAGE_DRAWN, f);
    const t = window.setTimeout(() => setClean(true), 20000);
    return () => { window.removeEventListener(PAGE_DRAWN, f); window.clearTimeout(t); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The words go in when the block opens, and after a change from the panel or Undo; typing leaves them alone.
  const fill = JSON.stringify([te.redraw, grow?.face ?? '', ready, k]);
  const first = useRef(true), filled = useRef(te.redraw);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const had = document.activeElement === el || first.current;
    // A change of font can come between two letters. The browser may not have told us yet where the
    // typing point is, so ask it. After Undo or the panel, the place is the one they set.
    if (filled.current === te.redraw && !first.current) { const at = placeIn(el); if (at) te1.current.range.current = at; }
    filled.current = te.redraw;
    looks.current = d.runs;
    el.replaceChildren(...d.runs.map((r, i) => { const s = document.createElement('span'); s.dataset.r = String(i); s.textContent = r.t; s.style.cssText = look(r, b, css, k); if (r.gw) { s.contentEditable = 'false'; s.className = 'pte-gap'; s.style.width = `${r.gw * k}px`; } return s; }));
    if (/\n$/.test(d.runs[d.runs.length - 1]?.t ?? '')) el.append(document.createElement('br'));
    if (live && had) {
      el.focus({ preventScroll: true });
      if (first.current) { const n = d.runs.reduce((x, r) => x + r.t.length, 0); const at = tapped && placeAt(el, ...tapped); tapped = null; te1.current.range.current = at ?? [n, n]; }
      select(el, ...te1.current.range.current);
    }
    first.current = false;
  }, [fill]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = ref.current;
    if (!el || !live) return;
    const read = () => {
      const out: EditRun[] = [];
      const walk = (n: Node, i: number) => { if (n.nodeType === 3) out.push({ ...(looks.current[i] ?? looks.current[0]), t: n.nodeValue ?? '' }); else { const j = (n as HTMLElement).dataset?.r; n.childNodes.forEach((x) => walk(x, j === undefined ? i : +j)); } };
      el.childNodes.forEach((n) => walk(n, Math.max(0, looks.current.length - 1)));
      const had = looks.current[0];
      te1.current.typed(out.length ? out.map((r) => ({ ...r, t: r.t.replace(/\u00a0/g, ' ') })) : [{ ...had, t: '' }]);
    };
    const put = (t: string) => { document.execCommand('insertText', false, t); };
    const on: Record<string, (e: Event) => void> = {
      beforeinput: (e) => {
        const ev = e as InputEvent;
        if (/^format|^history/.test(ev.inputType)) ev.preventDefault();
        if (ev.inputType === 'insertParagraph' || ev.inputType === 'insertLineBreak') { ev.preventDefault(); newLine(); }
      },
      input: read,
      keydown: (e) => {
        const ev = e as KeyboardEvent, key = ev.key.toLowerCase(), t = te1.current;
        if (ev.isComposing) return;
        if (ev.key === 'Escape') { ev.preventDefault(); return void t.close(); }
        if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
        if (key === 'z' || key === 'y') { ev.preventDefault(); t.undo(key === 'z' && !ev.shiftKey); }
        if (key === 'b' || key === 'i' || key === 'u') { ev.preventDefault(); toggle(t, key); }
      },
      paste: (e) => { e.preventDefault(); const t = (e as ClipboardEvent).clipboardData?.getData('text/plain') ?? ''; if (t) put(t.replace(/\s*\n\s*/g, ' ')); },
      drop: (e) => e.preventDefault(),
    };
    const newLine = () => { const [a, z] = te1.current.range.current; const text: EditRun[] = []; let c = 0; for (const r of te1.current.draft?.runs ?? []) { const from = c, to = (c += r.t.length), x = Math.max(0, Math.min(r.t.length, a - from)), y = Math.max(0, Math.min(r.t.length, z - from)); const here = a >= from && (a < to || c === textLen(te1.current.draft!.runs)) && !text.some((q) => q.t.includes('\u0000')); text.push({ ...r, t: r.t.slice(0, x) + (here ? '\u0000' : '') + r.t.slice(y) }); } te1.current.range.current = [a + 1, a + 1]; te1.current.typed(text.map((r) => ({ ...r, t: r.t.replace('\u0000', '\n') })), true); };
    const all = [...Object.keys(on), 'keyup', 'compositionstart', 'compositionupdate', 'compositionend', 'copy', 'cut', 'dragstart', 'mousedown', 'pointerdown', 'focusin'];
    // Nothing typed here reaches the editor of the PDF's boxes round it.
    const f = (e: Event) => { e.stopPropagation(); if (/^(keydown|beforeinput|input|paste)$/.test(e.type)) sel(); on[e.type]?.(e); };
    all.forEach((t) => el.addEventListener(t, f));
    const sel = () => { const at = placeIn(el); if (at) te1.current.select(...at); };
    document.addEventListener('selectionchange', sel);
    return () => { all.forEach((t) => el.removeEventListener(t, f)); document.removeEventListener('selectionchange', sel); };
  }, [live]);
  const turn = b.view.turn;
  const pushed = turn ? `rotate(${turn}deg) ` : '';
  // A finger's handle stands in the margin, clear of the line's number; above the line where there is no margin.
  const room = b.view.x * pg.width * px, hold = !onPhone() ? undefined : room >= 48 ? { left: -Math.min(MOVE_AWAY, room), top: S / 2 - 22 } : { left: 0, top: -48 };
  return (
    <div className={'pte-open' + (b.scan ? ' scan' : '') + (live ? '' : ' ghost') + (clean ? '' : ' early')} style={{ left: pct(b.view.x), top: pct(b.view.y), transform: `${pushed}translate(${shift * px}px, ${-d.moveY * px}px)`, transformOrigin: '0 0', ...(b.scan ? { minWidth: b.scan.w * px } : {}) }}>
      <div
        ref={ref}
        className="pte-box"
        role={live ? 'textbox' : undefined}
        aria-multiline={live || undefined}
        aria-label={live ? 'The words of this paragraph' : undefined}
        contentEditable={live ? true : undefined}
        suppressContentEditableWarning
        spellCheck={live}
        data-r="0"
        style={{ fontFamily: d.runs[0] ? css(d.runs[0]).family : undefined, width: width * px + 1, minHeight: S, fontSize: S, lineHeight: `${L}px`, marginTop: (b.scan ? b.scan.up / b.size : 0.9) * S - (L / 2 + 0.3 * S), ...(b.scan ? { width: 'max-content', minWidth: 8, transform: `scaleX(${b.scan.sx})`, transformOrigin: '0 0' } : {}), textAlign: d.align, textIndent: b.indent * k, letterSpacing: b.track ? `${b.track}em` : undefined, color: b.styles[d.runs[0]?.s]?.color }}
      />
      {live && (
        <>
          <span className="pte-frame" aria-hidden="true" />
          <button type="button" className="pte-move" style={hold} aria-label="Move these words" data-tip="Drag to move, or use the arrow keys" onKeyDown={(e) => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (m) { e.preventDefault(); e.stopPropagation(); const s = e.shiftKey ? 10 : 1; te.shape({ moveX: d.moveX + m[0] * s, moveY: d.moveY + m[1] * s }); } }} onPointerDown={(e) => { const { moveX, moveY } = d; drag(e, px, turn, (x, y, done) => te.shape({ moveX: moveX + x, moveY: moveY - y }, !done)); }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" /></svg>
          </button>
          {!b.scan && <button type="button" className="pte-wide" aria-label="Make this paragraph wider or narrower" data-tip="Drag to make the paragraph wider or narrower" onKeyDown={(e) => { const m = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (m) { e.preventDefault(); e.stopPropagation(); te.shape({ width: Math.max(20, width + m * (e.shiftKey ? 20 : 4)) }); } }} onPointerDown={(e) => drag(e, px, turn, (x, _, done) => te.shape({ width: Math.max(20, width + x) }, !done))} />}
        </>
      )}
    </div>
  );
}
const textLen = (runs: EditRun[]) => runs.reduce((n, r) => n + r.t.length, 0);
export function toggle(te: TextEditing, key: 'b' | 'i' | 'u') {
  const r = te.look();
  if (r) te.dress(key === 'u' ? { u: !r.u } : key === 'b' ? { b: !r.bold } : { i: !r.italic });
}
function look(r: EditRun, b: Block, css: FontFor, k: number): string {
  const st = b.styles[r.s] ?? b.styles[b.runs[0]?.s] ?? Object.values(b.styles)[0];
  const f = css(r), z = (r.z ?? st?.size ?? b.size) * k;
  return [`font-family:${f.family}`, `font-weight:${f.bold ? 700 : 400}`, `font-style:${f.italic ? 'italic' : 'normal'}`, `font-size:${z}px`, `color:${r.c ?? st?.color ?? '#000'}`, r.u ? 'text-decoration:underline' : '', r.r ? `vertical-align:${r.r * k}px;line-height:0` : ''].filter(Boolean).join(';');
}
// Characters from the start of the words to a place in them, and back.
function offset(el: HTMLElement, node: Node, at: number): number {
  const r = document.createRange();
  r.selectNodeContents(el);
  r.setEnd(node, at);
  return r.cloneContents().textContent?.length ?? 0;
}
/** Where a finger tapped, which is where a phone puts the cursor. */
let tapped: [number, number] | null = null;
function placeAt(el: HTMLElement, x: number, y: number): [number, number] | null {
  const r = document.caretRangeFromPoint?.(x, y);
  if (!r || !el.contains(r.startContainer)) return null;
  const n = offset(el, r.startContainer, r.startOffset);
  return [n, n];
}
function placeIn(el: HTMLElement): [number, number] | null {
  const s = getSelection();
  if (!s?.rangeCount || !el.contains(s.anchorNode) || !el.contains(s.focusNode)) return null;
  const r = s.getRangeAt(0);
  return [offset(el, r.startContainer, r.startOffset), offset(el, r.endContainer, r.endOffset)];
}
function select(el: HTMLElement, from: number, to: number) {
  const find = (n: number): [Node, number] => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let last: Text | null = null; while (w.nextNode()) { last = w.currentNode as Text; if (n <= last.length) return [last, n]; n -= last.length; } return last ? [last, last.length] : [el, 0]; };
  const s = getSelection(), r = document.createRange();
  r.setStart(...find(from));
  r.setEnd(...find(to));
  s?.removeAllRanges();
  s?.addRange(r);
}

// ---- a picture ----------------------------------------------------------------------------------
function Picture({ te, p, page, px }: { te: TextEditing; p: PagePicture; page: number; px: number }) {
  const [m, setM] = useState(p.m);
  useEffect(() => setM(p.m), [p.m]);
  const [l, b, r, t] = m, [l0, , r0, t0] = p.m, W = p.view.w / (r0 - l0), H = p.view.h / (p.m[3] - p.m[1]);
  const view = { ...p.view, x: p.view.x + (l - l0) * W, y: p.view.y - (t - t0) * H, w: (r - l) * W, h: (t - b) * H };
  const start = useMemo(() => m, [p.m]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (n: typeof m, done: boolean) => { setM(n); if (done && n.some((x, i) => Math.abs(x - start[i]) > 0.2)) te.movePicture(p, page, n); };
  // Corners keep the picture's shape.
  const corner = (sx: 0 | 1, sy: 0 | 1) => (e: React.PointerEvent) => drag(e, px, 0, (dx, _dy, done) => {
    const w = r - l, h = t - b, k = Math.max(12 / w, 12 / h, 1 + (sx ? dx : -dx) / w), nw = w * k, nh = h * k;
    set([sx ? l : r - nw, sy ? t - nh : b, sx ? l + nw : r, sy ? t : b + nh], done);
  });
  return (
    <div className="pte-pic" style={boxAt(view)} role="group" aria-label="Picture" tabIndex={0}
      onKeyDown={(e) => { const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (v) { e.preventDefault(); e.stopPropagation(); const s = e.shiftKey ? 10 : 1; set([l + v[0] * s, b + v[1] * s, r + v[0] * s, t + v[1] * s], true); } if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); te.dropPicture(p, page); } if (e.key === 'Escape') void te.close(); }}
      onPointerDown={(e) => { e.currentTarget.focus(); drag(e, px, 0, (dx, dy, done) => set([l + dx, b - dy, r + dx, t - dy], done)); }}>
      {([[0, 0], [1, 0], [0, 1], [1, 1]] as const).map(([x, y]) => <span key={`${x}${y}`} className="pte-corner" style={{ left: pct(x), top: pct(y), cursor: x === y ? 'nwse-resize' : 'nesw-resize' }} onPointerDown={corner(x, y)} />)}
    </div>
  );
}
