import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/react';
import { newId } from '../lib/tasks';
import { TextSelection } from '@tiptap/pm/state';
import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { BRANCHING, DEEP_MAX, endOfBranch, layoutOf, placeStyle, type DCell, type Layout } from './diagramTree';
import { elementAct, registerElement, useElementAct, type BarChoice } from './elementKinds';
import { RichAttrField } from './RichAttrField';
import { AttrWords } from '../communicative/richText';

// Diagrams teachers draw on the board: a mind map, a Venn diagram, a T-chart, a cline, a flow
// chart, a cycle, a tree, four squares and a pyramid. Every box is ordinary text, so it can hold
// anything a task can: words, IPA, a gap, a choice. The lines and arrows are drawn around the
// boxes wherever they end up, in the editor, for learners and on paper.

export type DgKind = 'mind' | 'venn' | 'compare' | 'cline' | 'flow' | 'steps' | 'cycle' | 'tree' | 'quad' | 'pyramid';
export type DgAttrs = { id: string; kind: DgKind; title: string; labels: string[] };

type Spec = { label: string; hint: string; min: number; max: number; add?: string; cellLabel?: (i: number, n: number) => string | null; ends?: string[] };
export const DG: Record<DgKind, Spec> = {
  mind: { label: 'Mind map', hint: 'A word or topic in the middle with ideas around it: vocabulary, brainstorming, planning', min: 3, max: DEEP_MAX, add: 'branch' },
  venn: { label: 'Venn diagram', hint: 'Two circles: what is only in one, and what they share', min: 3, max: 3, cellLabel: (i) => (i === 0 ? 'First circle' : i === 1 ? 'Both' : 'Second circle') },
  compare: { label: 'T-chart', hint: 'Columns side by side: pros and cons, formal and informal, then and now', min: 2, max: 4, add: 'column', cellLabel: () => 'Column title' },
  cline: { label: 'Cline', hint: 'A scale from one end to the other: always … never, certain … impossible, hot … freezing', min: 3, max: 8, add: 'point', ends: ['One end', 'The other end'] },
  flow: { label: 'Flow chart', hint: 'Steps in order with arrows: a process, a story, instructions, a sentence pattern', min: 2, max: 8, add: 'step' },
  steps: { label: 'Flow chart down the page', hint: 'Boxes of sentences, one under the other, with an arrow between them. Put numbered gaps in the boxes for a summary to complete', min: 2, max: 10, add: 'box' },
  cycle: { label: 'Cycle', hint: 'Steps that come round again: life cycles, daily routines, the water cycle', min: 3, max: 6, add: 'step' },
  tree: { label: 'Tree', hint: 'One word or idea at the top and its branches: word families, categories, a family tree', min: 3, max: DEEP_MAX, add: 'branch' },
  quad: { label: 'Four squares', hint: 'Two lines across each other: formal or informal, spoken or written, likely or unlikely', min: 4, max: 4, ends: ['Top', 'Bottom', 'Left', 'Right'] },
  pyramid: { label: 'Pyramid', hint: 'Levels from the top down: a ranking, from word to text, most to least important', min: 3, max: 5, add: 'level' },
};
export const DG_KINDS = Object.keys(DG) as DgKind[];

// ------------------------------------------------------------------ new diagrams, with an example
const p = (t: string): JSONContent => ({ type: 'paragraph', content: t ? [{ type: 'text', text: t }] : undefined });
const cell = (t: string, label = ''): JSONContent => ({ type: 'diagramCell', attrs: { label }, content: [p(t)] });
const EXAMPLES: Record<DgKind, { labels: string[]; cells: [string, string?][] }> = {
  mind: { labels: [], cells: [['Holidays'], ['places to stay'], ['transport'], ['things to do'], ['food']] },
  venn: { labels: [], cells: [['bark, need walks', 'Dogs'], ['pets, four legs', 'Both'], ['purr, climb', 'Cats']] },
  compare: { labels: [], cells: [['Could you…? I would like…', 'Formal'], ['Can you…? I want…', 'Informal']] },
  cline: { labels: ['100%', '0%'], cells: [['always'], ['usually'], ['often'], ['sometimes'], ['never']] },
  flow: { labels: [], cells: [['Wake up'], ['Have breakfast'], ['Go to school'], ['Start lessons']] },
  steps: { labels: [], cells: [['Choose a topic you know well.'], ['Make a plan: one idea for each paragraph.'], ['Write your first draft.'], ['Check your grammar and spelling.']] },
  cycle: { labels: [], cells: [['egg'], ['caterpillar'], ['chrysalis'], ['butterfly']] },
  tree: { labels: [], cells: [['act'], ['action'], ['actor'], ['active']] },
  quad: { labels: ['Formal', 'Informal', 'Spoken', 'Written'], cells: [['Good morning, everyone.'], ['Dear Sir or Madam,'], ['Hi! How’s it going?'], ['Hey, see you later x']] },
  pyramid: { labels: [], cells: [['word'], ['phrase'], ['sentence'], ['paragraph']] },
};
export const newDiagram = (kind: DgKind): JSONContent => {
  const ex = EXAMPLES[kind];
  return { type: 'diagram', attrs: { id: newId(), kind, title: '', labels: ex.labels }, content: ex.cells.map(([t, l]) => cell(t, l ?? '')) };
};

// ------------------------------------------------------------------ the lines and arrows
type R = { x: number; y: number; w: number; h: number };
const mid = (r: R) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
// Where the line from the middle of a box towards a point leaves the box.
function edge(r: R, to: { x: number; y: number }, gap = 5) {
  const c = mid(r);
  const dx = to.x - c.x;
  const dy = to.y - c.y;
  if (!dx && !dy) return c;
  const s = Math.min(dx ? (r.w / 2 + gap) / Math.abs(dx) : Infinity, dy ? (r.h / 2 + gap) / Math.abs(dy) : Infinity);
  return { x: c.x + dx * s, y: c.y + dy * s };
}

// Grid places (row, column) for the boxes around the middle, clockwise from the top.
const RING: Record<string, [number, number]> = { T: [1, 2], TR: [1, 3], R: [2, 3], BR: [3, 3], B: [3, 2], BL: [3, 1], L: [2, 1], TL: [1, 1] };
const MIND_ORDER = ['L', 'R', 'T', 'B', 'TL', 'TR', 'BR', 'BL'];
const CYCLE_ORDER: Record<number, string[]> = { 3: ['T', 'BR', 'BL'], 4: ['T', 'R', 'B', 'L'], 5: ['T', 'R', 'BR', 'BL', 'L'], 6: ['TL', 'TR', 'R', 'BR', 'BL', 'L'] };
function placeOf(kind: DgKind, i: number, n: number): React.CSSProperties | undefined {
  if (kind === 'mind') {
    if (i === 0) return { gridRow: 2, gridColumn: 2 };
    const [r, c] = RING[MIND_ORDER[(i - 1) % 8]];
    return { gridRow: r, gridColumn: c };
  }
  if (kind === 'cycle') {
    const [r, c] = RING[(CYCLE_ORDER[n] ?? CYCLE_ORDER[6])[i % 6]];
    return { gridRow: r, gridColumn: c };
  }
  if (kind === 'tree') return i === 0 ? { gridRow: 1, gridColumn: '1 / -1', justifySelf: 'center' } : { gridRow: 2 };
  return undefined;
}

// The boxes of one diagram, wherever they are on the page, relative to its stage.
function boxesOf(stage: HTMLElement) {
  const sr = stage.getBoundingClientRect();
  const z = sr.width ? stage.offsetWidth / sr.width : 1;
  return (Array.from(stage.querySelectorAll('.dg-cell')) as HTMLElement[])
    .filter((el) => el.closest('.dg-stage') === stage)
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { el, r: { x: (r.left - sr.left) * z, y: (r.top - sr.top) * z, w: r.width * z, h: r.height * z } };
    });
}

function Lines({ kind, id, stage, n, lay }: { kind: DgKind; id: string; stage: React.RefObject<HTMLDivElement>; n: number; lay?: Layout }) {
  const shapeKey = lay?.deep ? JSON.stringify([lay.parent, lay.places.map((pl) => pl.side)]) : '';
  const [shape, setShape] = useState<{ w: number; h: number; d: ReactNode } | null>(null);
  // Not a layout effect: the stage stands around this, so its ref isn't there yet when one runs.
  useEffect(() => {
    const st = stage.current;
    if (!st) return;
    let raf = 0;
    const draw = () => {
      raf = 0;
      const W = st.offsetWidth;
      const H = st.offsetHeight;
      const bx = boxesOf(st);
      const rs = bx.map((b) => b.r);
      const line = { stroke: 'var(--dg-ink)', strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
      const arrow = { ...line, markerEnd: `url(#dg-a-${id})` };
      const out: ReactNode[] = [];
      if (lay?.deep && kind === 'tree') {
        // Branches on branches: from under each box, down to each box under it.
        lay.parent.forEach((pi, i) => {
          if (pi === null || !rs[pi] || !rs[i]) return;
          const pr = rs[pi];
          const kidsTop = Math.min(...lay.parent.map((q, j) => (q === pi && rs[j] ? rs[j].y : Infinity)));
          const ym = (pr.y + pr.h + kidsTop) / 2;
          const x0 = pr.x + pr.w / 2;
          out.push(<path key={i} d={`M${x0} ${pr.y + pr.h + 3} V${ym} H${rs[i].x + rs[i].w / 2} V${rs[i].y - 6}`} {...arrow} />);
        });
      } else if (lay?.deep && kind === 'mind') {
        // Out from the side of each box to the box beyond it.
        lay.parent.forEach((pi, i) => {
          if (pi === null || !rs[pi] || !rs[i]) return;
          const pr = rs[pi];
          const cr = rs[i];
          const s = lay.places[i].side;
          const a = { x: s > 0 ? pr.x + pr.w + 2 : pr.x - 2, y: pr.y + pr.h / 2 };
          const b = { x: s > 0 ? cr.x - 2 : cr.x + cr.w + 2, y: cr.y + cr.h / 2 };
          const mx = (a.x + b.x) / 2;
          out.push(<path key={i} d={`M${a.x} ${a.y} C${mx} ${a.y} ${mx} ${b.y} ${b.x} ${b.y}`} {...line} />);
        });
      } else if (kind === 'mind' && rs.length > 1) {
        const c = mid(rs[0]);
        rs.slice(1).forEach((r, i) => {
          const a = edge(rs[0], mid(r), 2);
          const b = edge(r, c, 2);
          out.push(<path key={i} d={`M${a.x} ${a.y} Q${(a.x + b.x) / 2 + (b.y - a.y) * 0.12} ${(a.y + b.y) / 2 - (b.x - a.x) * 0.12} ${b.x} ${b.y}`} {...line} />);
        });
      } else if (kind === 'flow') {
        for (let i = 0; i < rs.length - 1; i++) {
          const a = edge(rs[i], mid(rs[i + 1]));
          const b = edge(rs[i + 1], mid(rs[i]), 8);
          out.push(<path key={i} d={`M${a.x} ${a.y} L${b.x} ${b.y}`} {...arrow} />);
        }
      } else if (kind === 'steps') {
        // A solid arrow down from the middle of each box to the next, like a coursebook flow chart.
        for (let i = 0; i < rs.length - 1; i++) {
          const x = W / 2;
          const y1 = rs[i].y + rs[i].h + 3;
          const y2 = rs[i + 1].y - 3;
          const head = Math.min(11, Math.max(6, (y2 - y1) * 0.55));
          out.push(<path key={i} className="dg-down" d={`M${x - 3.5} ${y1} H${x + 3.5} V${y2 - head} H${x + 10} L${x} ${y2} L${x - 10} ${y2 - head} H${x - 3.5} Z`} />);
        }
      } else if (kind === 'cycle' && rs.length > 2) {
        const cx = W / 2;
        const cy = H / 2;
        rs.forEach((r, i) => {
          const s = rs[(i + 1) % rs.length];
          const a = edge(r, mid(s));
          const b = edge(s, mid(r), 8);
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          const ox = mx - cx;
          const oy = my - cy;
          const len = Math.hypot(ox, oy) || 1;
          const bend = Math.min(40, Math.hypot(b.x - a.x, b.y - a.y) * 0.22);
          out.push(<path key={i} d={`M${a.x} ${a.y} Q${mx + (ox / len) * bend} ${my + (oy / len) * bend} ${b.x} ${b.y}`} {...arrow} />);
        });
      } else if (kind === 'tree' && rs.length > 1) {
        const root = rs[0];
        const top = Math.min(...rs.slice(1).map((r) => r.y));
        const ym = (root.y + root.h + top) / 2;
        const x0 = root.x + root.w / 2;
        out.push(<path key="stem" d={`M${x0} ${root.y + root.h + 3} V${ym}`} {...line} />);
        rs.slice(1).forEach((r, i) => out.push(<path key={i} d={`M${x0} ${ym} H${r.x + r.w / 2} V${r.y - 6}`} {...arrow} />));
      } else if (kind === 'venn') {
        out.push(
          <ellipse key="a" cx={W * 0.35} cy={H / 2} rx={W * 0.33} ry={Math.max(1, H / 2 - 2)} className="dg-ring a" />,
          <ellipse key="b" cx={W * 0.65} cy={H / 2} rx={W * 0.33} ry={Math.max(1, H / 2 - 2)} className="dg-ring b" />,
        );
      } else if (kind === 'cline' && rs.length > 1) {
        const ends = Array.from(st.querySelectorAll(':scope > .dg-end')) as HTMLElement[];
        if (rs[1].y >= rs[0].y + rs[0].h) {
          // On a phone the line runs down the page, with a mark at each box.
          const x = 12, end = (e: HTMLElement | undefined, y: number) => (e?.textContent?.trim() || e?.querySelector('input, .dg-end-in') ? y : null);
          const y1 = end(ends[0], ends[0]?.offsetTop + ends[0]?.offsetHeight + 8) ?? 6, y2 = end(ends[1], ends[1]?.offsetTop - 8) ?? H - 6;
          out.push(<path key="l" d={`M${x} ${y1} V${y2}`} {...line} markerStart={`url(#dg-s-${id})`} markerEnd={`url(#dg-a-${id})`} />);
          rs.forEach((r, i) => { const y = r.y + r.h / 2; out.push(<path key={'t' + i} d={`M${x - 7} ${y} H${r.x - 6}`} {...line} />); });
          setShape({ w: W, h: H, d: out });
          return;
        }
        const y = 16;
        const x1 = ends[0] ? ends[0].offsetLeft + ends[0].offsetWidth + 10 : 8;
        const x2 = ends[1] ? ends[1].offsetLeft - 10 : W - 8;
        out.push(<path key="l" d={`M${x1} ${y} H${x2}`} {...line} markerStart={`url(#dg-s-${id})`} markerEnd={`url(#dg-a-${id})`} />);
        rs.forEach((r, i) => {
          const x = r.x + r.w / 2;
          out.push(<path key={'t' + i} d={`M${x} ${y - 7} V${y + 7}`} {...line} />, <path key={'d' + i} d={`M${x} ${y + 11} V${r.y - 4}`} {...line} strokeDasharray="2 4" strokeWidth={1.5} />);
        });
      } else if (kind === 'pyramid' && rs.length) {
        // One triangle, cut into a band for each level; each box as wide as its band.
        const top = rs[0].y;
        const bottom = rs[rs.length - 1].y + rs[rs.length - 1].h;
        const lead = (bottom - top) * 0.35;
        const half = (y: number) => (W / 2) * ((y - top + lead) / (bottom - top + lead));
        rs.forEach((r, i) => {
          const y1 = i ? (rs[i - 1].y + rs[i - 1].h + r.y) / 2 : top;
          const y2 = i < rs.length - 1 ? (r.y + r.h + rs[i + 1].y) / 2 : bottom;
          const a = half(y1);
          const b = half(y2);
          out.push(<polygon key={i} points={`${W / 2 - a},${y1} ${W / 2 + a},${y1} ${W / 2 + b},${y2} ${W / 2 - b},${y2}`} className={'dg-band b' + (i % 3)} />);
          const want = `${Math.max(90, (half((y1 + y2) / 2) * 2 - 24))}px`;
          if (bx[i].el.style.maxWidth !== want) bx[i].el.style.maxWidth = want;
        });
      }
      setShape({ w: W, h: H, d: out });
    };
    const later = () => (raf ||= requestAnimationFrame(draw));
    const ro = new ResizeObserver(later);
    ro.observe(st);
    boxesOf(st).forEach((b) => ro.observe(b.el));
    const mo = new MutationObserver(later);
    mo.observe(st, { childList: true, subtree: true, characterData: true });
    later();
    return () => (ro.disconnect(), mo.disconnect(), cancelAnimationFrame(raf));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, id, stage, n, shapeKey]);
  if (!shape) return null;
  return (
    <svg className="dg-lines" width={shape.w} height={shape.h} viewBox={`0 0 ${shape.w} ${shape.h}`}  aria-hidden="true">
      <defs>
        <marker id={`dg-a-${id}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M1 1 L9 5 L1 9" fill="none" stroke="var(--dg-ink)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </marker>
        <marker id={`dg-s-${id}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M1 1 L9 5 L1 9" fill="none" stroke="var(--dg-ink)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </marker>
      </defs>
      {shape.d}
    </svg>
  );
}

// The diagram itself, the same for the editor and for learners. The boxes are its children.
export function DiagramFrame({ a, n, children, endLabel, head, cells }: { a: DgAttrs; n: number; children: ReactNode; endLabel?: (i: number) => ReactNode; head?: ReactNode; cells?: DCell[] }) {
  const stage = useRef<HTMLDivElement>(null);
  const kind = (DG[a.kind] ? a.kind : 'mind') as DgKind;
  const spec = DG[kind];
  const lay = cells && BRANCHING.has(kind) ? layoutOf(kind, cells) : undefined;
  const deep = !!lay?.deep;
  const ends = spec.ends ?? [];
  const own = a as unknown as Record<string, unknown>;
  const lab = (i: number) => endLabel?.(i) ?? (a.labels?.[i] ? <span><AttrWords attrs={own} field={`labels.${i}`} text={a.labels[i]} /></span> : null);
  return (
    <figure className={'dg k-' + kind + (deep ? ' is-deep' : '') + (n <= spec.min ? ' is-least' : '') + (n >= DEEP_MAX ? ' is-full' : '')} data-n={n} style={{ ['--dg-n' as string]: Math.max(1, n - (kind === 'tree' ? 1 : 0)), ...(deep && lay ? { ['--dg-cols' as string]: lay.cols, ['--dg-rows' as string]: lay.rows } : {}) }}>
      {head}
      {a.title && !head && <figcaption className="dg-title"><AttrWords attrs={own} field="title" text={a.title} /></figcaption>}
      <div className={'dg-stage' + (kind === 'quad' ? ' has-axes' : '')} ref={stage}>
        <Lines kind={kind} id={a.id || 'x'} stage={stage} n={n} lay={lay} />
        {kind === 'cline' && ends.map((_, i) => (
          <span key={i} className={'dg-end e' + i} contentEditable={false}>
            {lab(i)}
          </span>
        ))}
        {kind === 'quad' && ends.map((_, i) => (
          <span key={i} className={'dg-axis x' + i} contentEditable={false}>
            {lab(i)}
          </span>
        ))}
        {children}
      </div>
    </figure>
  );
}
export const cellStyle = placeOf;
// The place of every box: branches on branches when the diagram has them, else the usual places.
export function cellStyles(kind: DgKind, cells: DCell[]): (React.CSSProperties | undefined)[] {
  const lay = BRANCHING.has(kind) ? layoutOf(kind, cells) : null;
  return cells.map((_, i) => (lay?.deep ? placeStyle(kind, lay.places[i]) : placeOf(kind, i, cells.length)));
}

// ------------------------------------------------------------------ branches: + on every box, Tab and Enter
const cellsOf = (dg: PMNode): DCell[] => { const out: DCell[] = []; dg.forEach((c) => out.push({ id: c.attrs.id, parent: c.attrs.parent })); return out; };
const cellPos = (dg: PMNode, dgPos: number, i: number) => { let at = dgPos + 1; for (let k = 0; k < i; k++) at += dg.child(k).nodeSize; return at; };

// A new box under box `under`, placed after the box `after` and everything under it.
export function addBranch(editor: Editor, dgPos: number, under: number, after = under) {
  const dg = editor.state.doc.nodeAt(dgPos);
  if (!dg || dg.type.name !== 'diagram' || dg.childCount >= DEEP_MAX) return false;
  const cells = cellsOf(dg);
  let tr = editor.state.tr;
  let pid: string | null = null;
  if (under > 0) {
    pid = cells[under].id ?? null;
    if (!pid) {
      pid = newId();
      const at = cellPos(dg, dgPos, under);
      tr = tr.setNodeMarkup(at, undefined, { ...dg.child(under).attrs, id: pid });
    }
  }
  const last = endOfBranch(cells, after);
  const at = cellPos(dg, dgPos, last) + dg.child(last).nodeSize;
  tr = tr.insert(at, editor.schema.nodeFromJSON({ type: 'diagramCell', attrs: { label: '', id: newId(), parent: pid }, content: [p('')] }));
  tr = tr.setSelection(TextSelection.create(tr.doc, at + 2));
  editor.view.dispatch(tr.scrollIntoView());
  editor.view.focus();
  return true;
}

// Take a box away; what was under it moves up to its parent, so nothing written is lost.
function removeBox(editor: Editor, dgPos: number, i: number) {
  const dg = editor.state.doc.nodeAt(dgPos);
  if (!dg) return;
  const me = dg.child(i);
  let tr = editor.state.tr;
  if (me.attrs.id) dg.forEach((c, _o, k) => { if (c.attrs.parent && c.attrs.parent === me.attrs.id) tr = tr.setNodeMarkup(cellPos(dg, dgPos, k), undefined, { ...c.attrs, parent: me.attrs.parent ?? null }); });
  const at = cellPos(dg, dgPos, i);
  tr = tr.delete(at, at + me.nodeSize);
  editor.view.dispatch(tr);
}

// The cursor's box in a mind map or tree, if it is in one.
function branchAt(editor: Editor) {
  const { $from, empty } = editor.state.selection;
  if (!empty) return null;
  for (let d = $from.depth; d > 1; d--) {
    if ($from.node(d).type.name !== 'diagramCell') continue;
    const dg = $from.node(d - 1);
    if (!BRANCHING.has(String(dg.attrs.kind))) return null;
    return { dgPos: $from.before(d - 1), i: $from.index(d - 1), dg };
  }
  return null;
}


// ------------------------------------------------------------------ in the editor
function DiagramView({ node, updateAttributes, editor, getPos, selected }: NodeViewProps) {
  const a = node.attrs as DgAttrs;
  const kind = (DG[a.kind] ? a.kind : 'mind') as DgKind;
  const spec = DG[kind];
  const n = node.childCount;
  const editable = editor.isEditable;
  const add = () => {
    const pos = typeof getPos === 'function' ? getPos() : null;
    if (pos == null || n >= spec.max) return;
    if (BRANCHING.has(kind)) { addBranch(editor, pos, 0); return; }
    const c = editor.schema.nodeFromJSON(cell(''));
    editor.view.dispatch(editor.state.tr.insert(pos + node.nodeSize - 1, c));
  };
  // Another kind keeps what is written; boxes are added when the new kind needs more.
  const change = (k: DgKind) => {
    const pos = typeof getPos === 'function' ? getPos() : null;
    if (pos == null) return;
    let tr = editor.state.tr.setNodeMarkup(pos, undefined, { ...a, kind: k, labels: a.labels?.length ? a.labels : EXAMPLES[k].labels });
    const end = pos + node.nodeSize - 1;
    for (let i = n; i < DG[k].min; i++) tr = tr.insert(end, editor.schema.nodeFromJSON(cell('')));
    editor.view.dispatch(tr);
  };
  // The kind of diagram and “Add a branch” are in its settings and on its small bar, not on the page.
  useElementAct(getPos as () => number | undefined, { add, ...Object.fromEntries(DG_KINDS.map((k) => ['kind-' + k, () => change(k)])) });
  const labelsWith = (i: number, v: string) => {
    const labels = [...(a.labels ?? [])];
    while (labels.length <= i) labels.push('');
    labels[i] = v;
    return labels;
  };
  // Every box in its place: the diagram redraws when any box changes; a box alone does not.
  const own = useRef<HTMLDivElement>(null);
  // The boxes are put in the page after this view is first drawn: until they are all there, look again on the next
  // frame (a few times at most), so a diagram is laid out as soon as it shows, not at the first click.
  const [, again] = useState(0), tries = useRef(0);
  useLayoutEffect(() => {
    const fig = own.current?.closest('.dg-node');
    if (!fig) return;
    const boxes = Array.from(fig.querySelectorAll<HTMLElement>('.dg-cell')).filter((el) => el.closest('.dg-node') === fig);
    let wait = 0;
    if (boxes.length < n && tries.current < 20) { tries.current++; wait = requestAnimationFrame(() => again((x) => x + 1)); } else if (boxes.length >= n) tries.current = 0;
    const cells = cellsOf(node);
    const styles = cellStyles(kind, cells);
    const lay = BRANCHING.has(kind) ? layoutOf(kind, cells) : null;
    boxes.forEach((el, i) => {
      const st = styles[i] ?? {};
      el.style.gridRow = st.gridRow === undefined ? '' : String(st.gridRow);
      el.style.gridColumn = st.gridColumn === undefined ? '' : String(st.gridColumn);
      el.style.justifySelf = st.justifySelf === undefined ? '' : String(st.justifySelf);
      el.style.alignSelf = st.alignSelf === undefined ? '' : String(st.alignSelf);
      const side = lay?.deep ? lay.places[i]?.side : 0;
      if (side) el.dataset.side = side > 0 ? 'r' : 'l'; else delete el.dataset.side;
    });
    return () => { if (wait) cancelAnimationFrame(wait); };
  });
  const endLabel = editable ? (i: number) => <RichAttrField attrs={node.attrs} field={`labels.${i}`} text={a.labels?.[i] ?? ''} update={updateAttributes} className="dg-end-in" label={`End label ${i + 1}`} placeholder={spec.ends?.[i] ?? ''} set={(words, richWords) => updateAttributes({ labels: labelsWith(i, words), richWords })} /> : undefined;
  return (
    <NodeViewWrapper className={'dg-node' + (selected ? ' is-selected' : '')} data-diagram="">
      <DiagramFrame
        a={a}
        n={n}
        cells={cellsOf(node)}
        endLabel={endLabel}
        head={
          <div className="dg-ed-head" contentEditable={false} ref={own}>
            {editable ? <RichAttrField attrs={node.attrs} field="title" text={a.title ?? ''} update={updateAttributes} className="dg-title-in" label="Title (optional)" name="diagram title" placeholder="Title (optional)" /> : <span className="dg-title-in"><AttrWords attrs={node.attrs} field="title" text={a.title ?? ''} /></span>}
          </div>
        }
      >
        <NodeViewContent className="dg-cells" />
      </DiagramFrame>
    </NodeViewWrapper>
  );
}

function CellView({ node, updateAttributes, editor, getPos, deleteNode }: NodeViewProps) {
  const pos = typeof getPos === 'function' ? getPos() : null;
  const $p = pos != null ? editor.state.doc.resolve(pos) : null;
  const parent = $p?.parent;
  const kind = ((parent?.attrs.kind as DgKind) ?? 'mind') as DgKind;
  const spec = DG[kind] ?? DG.mind;
  const n = parent?.childCount ?? 1;
  const i = $p ? $p.index() : 0;
  const lab = spec.cellLabel?.(i, n) ?? null;
  const editable = editor.isEditable;
  const branching = BRANCHING.has(kind);
  const dgPos = $p ? $p.before() : null;
  // Its place in the grid is set by the diagram (DiagramView), which sees every box change.
  return (
    <NodeViewWrapper className={'dg-cell c' + i + (i === 0 && branching ? ' main' : '')}>
      {lab !== null && (
        <div contentEditable={false}>
          {editable ? <RichAttrField attrs={node.attrs} field="label" update={updateAttributes} className="dg-cell-label" label={lab} placeholder={lab} /> : <span className="dg-cell-label"><AttrWords attrs={node.attrs} field="label" text={String(node.attrs.label ?? '')} /></span>}
        </div>
      )}
      <NodeViewContent className="dg-cell-body" />
      {/* Whether the diagram can lose or gain a box changes with the others: the diagram's own class hides these (.is-least, .is-full). */}
      {editable && spec.add && !(i === 0 && branching) && (
        <button type="button" className="dg-cell-x" contentEditable={false} onClick={() => (branching && dgPos != null ? removeBox(editor, dgPos, i) : deleteNode())} aria-label="Remove this box" data-tip="Remove this box">
          ×
        </button>
      )}
      {editable && branching && dgPos != null && (
        <button type="button" className="dg-cell-add" contentEditable={false} onMouseDown={(e) => e.preventDefault()} onClick={() => addBranch(editor, dgPos, i)} aria-label="Add a branch to this box" data-tip="Add a branch (Tab)">
          +
        </button>
      )}
    </NodeViewWrapper>
  );
}

export const DiagramCell = Node.create({
  name: 'diagramCell',
  content: 'block+',
  defining: true,
  isolating: true,
  addAttributes: () => ({
    label: { default: '', parseHTML: (el: HTMLElement) => el.getAttribute('data-label') ?? '', renderHTML: (x: { label: string }) => (x.label ? { 'data-label': x.label } : {}) },
    id: { default: null, parseHTML: (el: HTMLElement) => el.getAttribute('data-id'), renderHTML: (x: { id: string | null }) => (x.id ? { 'data-id': x.id } : {}) },
    parent: { default: null, parseHTML: (el: HTMLElement) => el.getAttribute('data-parent'), renderHTML: (x: { parent: string | null }) => (x.parent ? { 'data-parent': x.parent } : {}) },
  }),
  // In a mind map or tree: Tab adds a branch to this box, Enter a box beside it, Shift+Enter a new line.
  addKeyboardShortcuts() {
    const here = () => branchAt(this.editor);
    return {
      Tab: () => { const b = here(); return !!b && addBranch(this.editor, b.dgPos, b.i); },
      Enter: () => {
        const b = here();
        if (!b) return false;
        const parent = layoutOf(String(b.dg.attrs.kind), cellsOf(b.dg)).parent[b.i];
        return addBranch(this.editor, b.dgPos, parent ?? 0, b.i === 0 ? 0 : b.i);
      },
      'Shift-Enter': () => !!here() && this.editor.commands.setHardBreak(),
    };
  },
  parseHTML: () => [{ tag: 'div[data-dg-cell]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-dg-cell': '' }), 0],
  addNodeView: () => ReactNodeViewRenderer(CellView),
});

export const DiagramNode = Node.create({
  name: 'diagram',
  group: 'block',
  content: 'diagramCell+',
  defining: true,
  isolating: true,
  draggable: true,
  addAttributes: () => ({
    id: { default: null },
    kind: { default: 'mind', parseHTML: (el: HTMLElement) => el.getAttribute('data-kind') || 'mind', renderHTML: (x: { kind: string }) => ({ 'data-kind': x.kind }) },
    title: { default: '', parseHTML: (el: HTMLElement) => el.getAttribute('data-title') ?? '', renderHTML: (x: { title: string }) => (x.title ? { 'data-title': x.title } : {}) },
    labels: {
      default: [],
      parseHTML: (el: HTMLElement) => {
        try {
          return JSON.parse(el.getAttribute('data-labels') || '[]');
        } catch {
          return [];
        }
      },
      renderHTML: (x: { labels: string[] }) => (x.labels?.length ? { 'data-labels': JSON.stringify(x.labels) } : {}),
    },
  }),
  parseHTML: () => [{ tag: 'div[data-diagram]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-diagram': '' }), 0],
  addNodeView: () => ReactNodeViewRenderer(DiagramView),
});

registerElement('diagram', {
  name: (n) => (DG[n.attrs.kind as DgKind] ?? DG.mind).label,
  within: true,
  choices: ({ node, pos }) => {
    const kind = (DG[node.attrs.kind as DgKind] ? node.attrs.kind : 'mind') as DgKind, spec = DG[kind], n = node.childCount;
    const list: BarChoice[] = [{ type: 'select', label: 'Kind of diagram', value: kind, options: DG_KINDS.filter((k) => DG[k].max >= n).map((k) => ({ value: k, label: DG[k].label })), set: (v) => elementAct(pos, 'kind-' + v) }];
    if (spec.add && n < spec.max) list.unshift({ type: 'button', label: `Add a ${spec.add}`, run: () => elementAct(pos, 'add') });
    return list;
  },
});
