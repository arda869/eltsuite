import { byTouch } from '../../lib/touch';
import type { Editor } from '@tiptap/react';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection } from '@tiptap/pm/state';
import { zoomOf } from '../../lib/zoom';
import { setPlaceKit, type ElementProps } from '../../editor/elementKinds';
import { nodeAtSafe } from '../../editor/liftDrag';
import { PHint, PSection, PSeg } from '../../editor/ElementPanel';
import { newPlace, orderFor, PLACEABLE, readPlace, WIDE, WRAPS, type Place, type Wrap } from './place';
import { canStand, PLACED } from './placeFlow';
import { CmField, NumField } from './fields';
import './place-panel.css';

// Where a thing stands on the page: its part of the settings at the right, and dragging it by its six dots.

const domOf = (editor: Editor, pos: number) => { const d = editor.view.nodeDOM(pos); return d instanceof HTMLElement ? d : null; };
type Where = { paged: boolean; z: number; /** Its left and top, from the text's left edge and the page area's top. */ x: number; y: number; w: number; h: number; page: number; pageTop: number; textLeft: number; textWidth: number; pageW: number; pageH: number; base: DOMRect };
/** Where a thing is on screen now, in the document's own px. */
export function whereIs(editor: Editor, el: HTMLElement): Where {
  const root = editor.view.dom as HTMLElement, z = zoomOf(root), paper = root.closest<HTMLElement>('.pg-paper'), rr = root.getBoundingClientRect(), cs = getComputedStyle(root);
  const inner = el.matches('[data-place]') ? el : el.querySelector<HTMLElement>('.pic, .shp') ?? el, r = inner.getBoundingClientRect();
  const turned = el.style.transform && el.style.transform !== 'none', c = getComputedStyle(el);
  const w = turned ? parseFloat(c.width) : r.width / z, h = turned ? parseFloat(c.height) : r.height / z;
  const left = (r.left + r.width / 2 - rr.left) / z - w / 2, textLeft0 = parseFloat(cs.paddingLeft) || 0;
  if (!paper) { const top = (r.top + r.height / 2 - rr.top) / z - h / 2; return { paged: false, z, x: left - textLeft0, y: top, w, h, page: 0, pageTop: 0, textLeft: 0, textWidth: root.clientWidth - textLeft0 - (parseFloat(cs.paddingRight) || 0), pageW: 0, pageH: 0, base: rr }; }
  const pr = paper.getBoundingClientRect(), sheets = [...paper.querySelectorAll<HTMLElement>(':scope > .pg-sheet')].map((s) => { const b = s.getBoundingClientRect(); return { top: (b.top - pr.top) / z, h: b.height / z }; });
  const y = (r.top + r.height / 2 - pr.top) / z - h / 2;
  let page = 0;
  while (page + 1 < sheets.length && sheets[page + 1].top <= y + h / 2) page++;
  return { paged: true, z, x: left - textLeft0, y, w, h, page, pageTop: sheets[page]?.top ?? 0, textLeft: (rr.left - pr.left) / z + textLeft0, textWidth: rr.width / z - textLeft0 - (parseFloat(cs.paddingRight) || 0), pageW: pr.width / z, pageH: sheets[page]?.h ?? 0, base: pr };
}
const topOf = (w: Where, el: Element) => (el.getBoundingClientRect().top - w.base.top) / w.z;

/** The paragraph (or, for a block, the block after it) a thing at `pos` belongs to. */
function anchorAt(editor: Editor, pos: number, node: PMNode): HTMLElement | null {
  const $p = editor.state.doc.resolve(pos);
  if (node.isInline) return domOf(editor, $p.before($p.depth));
  let at = pos + node.nodeSize;
  for (let i = $p.index() + 1; i < $p.parent.childCount; i++) { const n = $p.parent.child(i); if (!n.attrs.place) return domOf(editor, at); at += n.nodeSize; }
  return null;
}
/** Everything a thing can belong to, in order, with where each stands. */
function anchors(editor: Editor, node: PMNode, w: Where) {
  const out: { pos: number; top: number; at: number }[] = [];
  editor.state.doc.descendants((n, pos, parent) => {
    if (n.type.name === 'table' || n.type.name === 'textBox') { if (!node.isInline && !n.attrs.place && parent === editor.state.doc) { const d = domOf(editor, pos); if (d) out.push({ pos, top: topOf(w, d), at: pos }); } return false; }
    if (node.isInline ? n.isTextblock : parent === editor.state.doc && !n.attrs.place) { const d = domOf(editor, pos); if (d) out.push({ pos, top: topOf(w, d), at: node.isInline ? pos + 1 : pos }); return false; }
    return n.type.name === 'docSection' || (node.isInline && /List$|Item$|blockquote/.test(n.type.name));
  });
  return out;
}

/** The same thing at a new spot, as a place: what it says depends on what it moves with. */
function placeAt(editor: Editor, pos: number, node: PMNode, p: Place, x: number, y: number, w: Where): { place: Place; to: number | null } {
  const list = anchors(editor, node, w), pageOf = (top: number) => (w.paged ? Math.floor(top / (w.pageH + 24)) : 0), page = w.paged ? pageOf(Math.max(0, y + w.h / 2)) : 0;
  const mine = node.isInline ? editor.state.doc.resolve(pos).before(editor.state.doc.resolve(pos).depth) : (() => { const a = anchorAt(editor, pos, node); return list.find((l) => a && domOf(editor, l.pos) === a)?.pos ?? -1; })();
  const own = list.find((l) => l.pos === mine), onPage = list.filter((l) => pageOf(l.top) === page);
  if (p.from === 'page' && w.paged) {
    const to = own && pageOf(own.top) === page ? null : onPage[0] ?? null;
    return { place: { ...p, x: w.textLeft + x, y: y - page * (w.pageH + 24) }, to: to ? to.at : null };
  }
  const best = [...onPage].reverse().find((l) => l.top <= y + 4) ?? onPage[0] ?? own;
  const to = best && best.pos !== mine ? best : null, top = (to ?? own ?? best)?.top ?? 0;
  return { place: { ...p, from: 'text', x, y: y - top }, to: to ? to.at : null };
}
const round = (p: Place): Place => ({ ...p, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
function commit(editor: Editor, pos: number, node: PMNode, place: Place | null, to: number | null = null) {
  let tr = editor.state.tr, at = pos;
  const attrs = { ...node.attrs, place: place && round(place) };
  if (to === null) tr.setNodeMarkup(pos, undefined, attrs);
  else {
    const next = node.type.create(attrs, node.content, node.marks);
    tr = tr.delete(pos, pos + node.nodeSize);
    at = tr.mapping.map(to, -1);
    tr.insert(at, next);
  }
  if (tr.doc.nodeAt(at)?.type === node.type) tr.setSelection(NodeSelection.create(tr.doc, at));
  editor.view.dispatch(tr);
}

/** Dragging a thing that stands free: it follows the pointer and stays where it is dropped. Near the edges
 * and the middle of the text it lines up with them (Alt: it doesn't). Escape puts it back. */
function dragPlaced(editor: Editor, pos: number, e: { clientX: number; clientY: number; preventDefault?: () => void }, onClick: () => void) {
  const node = nodeAtSafe(editor.state.doc, pos), el = domOf(editor, pos), p = node && readPlace(node.attrs.place);
  if (!node || !el || !p) return;
  e.preventDefault?.();
  const w = whereIs(editor, el), x0 = e.clientX, y0 = e.clientY, was = el.style.translate;
  const guide = document.createElement('div');
  guide.className = 'pl-guide';
  let moving = false, x = w.x, y = w.y;
  const move = (ev: PointerEvent) => {
    if (!moving && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return;
    if (!moving) { moving = true; document.body.append(guide); document.body.classList.add('is-dragging-inline'); el.classList.add('pl-moving'); }
    x = w.x + (ev.clientX - x0) / w.z; y = w.y + (ev.clientY - y0) / w.z;
    guide.hidden = true;
    const lines = [[0, 0], [w.textWidth / 2, w.w / 2], [w.textWidth, w.w]];
    const near = ev.altKey ? undefined : lines.map(([line, own]) => ({ line, x: line - own })).filter((l) => Math.abs(l.x - x) < 6)[0];
    if (near) {
      x = near.x;
      const left = (w.paged ? w.base.left + w.textLeft * w.z : w.base.left + parseFloat(getComputedStyle(editor.view.dom).paddingLeft)) + near.line * w.z;
      guide.hidden = false;
      guide.style.left = left + 'px';
    }
    el.style.translate = `${x - w.x}px ${y - w.y}px`;
  };
  const stop = () => {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); window.removeEventListener('keydown', key, true);
    guide.remove(); el.classList.remove('pl-moving'); document.body.classList.remove('is-dragging-inline'); el.style.translate = was;
  };
  const cancel = () => stop();
  const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); stop(); } };
  const up = () => {
    stop();
    const now = nodeAtSafe(editor.state.doc, pos);
    if (!moving) { if (now === node) { editor.commands.setNodeSelection(pos); editor.view.focus(); } onClick(); return; }
    if (now !== node) return;
    const next = placeAt(editor, pos, node, p, x, y, w);
    commit(editor, pos, node, next.place, next.to);
    editor.view.focus();
  };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel); window.addEventListener('keydown', key, true);
}

function WrapIcon({ kind }: { kind: Wrap | 'line' }) {
  const lines = (d: string) => <path d={d} strokeWidth="1.5" />;
  return (
    <svg width="28" height="24" viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true">
      {kind === 'line' && <>{lines('M3 5h22M3 19h22M3 13h5M20 13h5')}<rect x="10.5" y="8.5" width="7" height="6" rx="1" fill="var(--accent)" stroke="none" /></>}
      {kind === 'square' && <>{lines('M3 4h22M3 9h4M21 9h4M3 14h4M21 14h4M3 20h22')}<rect x="9.5" y="7" width="9" height="9.5" rx="1" fill="var(--accent)" stroke="none" /></>}
      {kind === 'tb' && <>{lines('M3 4h22M3 20h22')}<rect x="9" y="7.5" width="10" height="9" rx="1" fill="var(--accent)" stroke="none" /></>}
      {kind === 'behind' && <><rect x="8" y="4" width="12" height="16" rx="1" fill="var(--accent)" fillOpacity=".35" stroke="none" />{lines('M3 5h22M3 10h22M3 15h22M3 20h22')}</>}
      {kind === 'front' && <>{lines('M3 5h22M3 10h22M3 15h22M3 20h22')}<rect x="8" y="4" width="12" height="16" rx="1" fill="var(--accent)" stroke="none" /></>}
    </svg>
  );
}

function PlacePanel({ editor, node, pos, update }: ElementProps) {
  const p = readPlace(node.attrs.place), el = domOf(editor, pos);
  const set = (more: Partial<Place>) => { if (p) update({ place: round({ ...p, ...more }) }); };
  const wide = WIDE.has(node.type.name);
  const wrap = (v: Wrap | 'line') => {
    if (v === (p?.wrap ?? 'line')) return;
    if (v === 'line') { update({ place: null }); return; }
    if (p) { set({ wrap: v }); return; }
    // It starts where it stands now, so choosing a way to wrap moves nothing but the words. A wide thing
    // takes half the text's width, or there would be no room beside it.
    if (!el) return;
    const w = whereIs(editor, el), a = anchorAt(editor, pos, node), width = wide ? (v === 'square' ? Math.round(Math.min(w.w, w.textWidth * 0.48)) : Math.round(w.w)) : undefined;
    const y = node.isInline && a ? w.y - topOf(w, a) : 0;
    update({ place: round(newPlace(v, { x: Math.max(0, w.x), y: Math.abs(y) < 6 ? 0 : y, ...(width ? { w: width } : {}) })) });
  };
  const free = el && p ? whereIs(editor, el) : null;
  const from = (v: 'text' | 'page') => {
    if (!p || !el || v === p.from) return;
    // Nothing moves: only what it is measured from.
    const w = whereIs(editor, el), next = placeAt(editor, pos, node, { ...p, from: v }, w.x, w.y, w);
    commit(editor, pos, node, next.place, next.to);
  };
  const order = (dir: 'front' | 'back') => {
    const all: { p: Place; own: boolean }[] = [];
    editor.state.doc.descendants((n, at) => { const q = readPlace(n.attrs.place); if (q) all.push({ p: q, own: at === pos }); });
    if (p) set({ z: orderFor(all, dir) });
  };
  const across = (k: 0 | 0.5 | 1) => { if (p && free) set({ x: (p.from === 'page' ? free.textLeft : 0) + (free.textWidth - free.w) * k }); };
  return (
    <PSection title="Place">
      <div className="pl-wraps" role="radiogroup" aria-label="Text wrapping">
        {WRAPS.map((o) => <button key={o.value} type="button" role="radio" aria-checked={(p?.wrap ?? 'line') === o.value} className={(p?.wrap ?? 'line') === o.value ? 'on' : ''} data-tip={o.tip} onClick={() => wrap(o.value)}><WrapIcon kind={o.value} /><span>{o.label}</span></button>)}
      </div>
      {p && <>
        {p.wrap === 'square' && <PSeg label="Words on" value={p.side} options={[['both', 'Both sides'], ['left', 'The left'], ['right', 'The right']]} set={(side) => set({ side })} />}
        {(free?.paged || p.from === 'page') && <PSeg label="When the text moves" value={p.from} options={[['text', 'Moves with it'], ['page', 'Stays on the page']]} set={from} />}
        <div className="el-field"><span className="el-label">Line up with the text</span><span className="el-btns pl-3">
          {([[0, 'Left'], [0.5, 'Middle'], [1, 'Right']] as const).map(([k, l]) => <button key={l} type="button" className="ne-btn" onClick={() => across(k)}>{l}</button>)}
        </span></div>
        <div className="tp-two">
          <CmField label={p.from === 'page' ? 'From the page’s left' : 'From the text’s left'} value={p.x} min={-1000} max={2000} set={(x) => set({ x })} />
          <CmField label={p.from === 'page' ? 'From the page’s top' : 'From its paragraph'} value={p.y} min={-2000} max={3000} set={(y) => set({ y })} />
          {(p.wrap === 'square' || p.wrap === 'tb') && <CmField label="Distance from words" value={p.gap} max={190} step={0.1} set={(gap) => set({ gap })} />}
          <NumField label="Turn" unit="°" value={p.rot} min={-360} max={360} step={5} set={(rot) => set({ rot: ((rot % 360) + 360) % 360 })} />
          {wide && <CmField label="Width" value={p.w ?? free?.w ?? 300} min={60} max={1400} set={(w) => set({ w })} />}
        </div>
        <div className="el-field"><span className="el-label">Order</span><span className="el-btns">
          <button type="button" className="ne-btn" onClick={() => order('front')}>Bring to front</button>
          <button type="button" className="ne-btn" onClick={() => order('back')}>Send to back</button>
        </span></div>
        <PHint>{byTouch() ? 'On a phone the item is in line with the text. On paper and on a computer it stands where you place it.' : `${p.wrap === 'behind' ? 'To select the item again, click where there’s no text, or hold Alt and click.' : 'Drag the six dots to move the item.'} On a phone, it’s in line with the text.`}</PHint>
      </>}
    </PSection>
  );
}

setPlaceKit({
  takes: ({ editor, node, pos }) => (PLACEABLE as readonly string[]).includes(node.type.name) && 'place' in node.attrs && !!editor.view.dom.closest('.pg-paper, .pg-flow') && !!domOf(editor, pos) && canStand(domOf(editor, pos)!),
  stands: (editor, pos) => { const el = domOf(editor, pos); return !!el?.matches(PLACED) && getComputedStyle(el).position === 'absolute'; },
  drag: dragPlaced,
  Panel: PlacePanel,
});
