import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { OnPage } from '../comments/OnPage';
import { tellClass, useClassPeople } from '../comments/named';
import { useAuth } from '../lib/auth';
import { joinLines, keepUnsent, namedIn, paperOf, scrollerOf, unsentIn, type Place } from '../comments/model';
import { UiIcon } from './UiIcon';
import { zoomOf } from '../lib/zoom';
import { tell } from '../lib/ask';
import { addAnnotation, removeMark, replyTo, updateAnnotation, type AnnColor, type Annotation, type Code } from '../lib/annotations';

// Highlights, underlines and comments drawn over the task text. They are stored as a block
// key plus character offsets, so they land on the same words at any text size or width. The comments open on their
// words, as in every other place (src/comments).

const SKIP = '[data-qid], .q-num, .reveal-ans, .flag-icon, .grip, .ann-layer, .cx-layer';
// Marker colours, and a deeper line of the same colour for highlights the class can see too.
const COLORS: { key: AnnColor; bg: string; line: string }[] = [
  { key: 'yellow', bg: 'rgba(250, 216, 80, 0.5)', line: '#d9a514' },
  { key: 'green', bg: 'rgba(140, 205, 140, 0.45)', line: '#4f9a5a' },
  { key: 'pink', bg: 'rgba(240, 150, 180, 0.45)', line: '#c9557d' },
];
const colorOf = (c?: AnnColor) => COLORS.find((x) => x.key === c) ?? COLORS[0];

function textNodes(el: HTMLElement) {
  const out: Text[] = [];
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => ((n.parentElement?.closest(SKIP) && el.contains(n.parentElement.closest(SKIP))) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  let n: Node | null;
  while ((n = w.nextNode())) out.push(n as Text);
  return out;
}

// Character offset of a point (node, offset) inside a block.
function offsetIn(block: HTMLElement, node: Node, off: number) {
  let total = 0;
  for (const t of textNodes(block)) {
    if (t === node) return total + off;
    if (node.contains(t) || (node.nodeType === 1 && (node as Element).contains(t))) {
      // A point given as an element and child index: count text before that child.
      const range = document.createRange();
      range.setStart(block, 0);
      range.setEnd(node, off);
      return range.toString().length;
    }
    total += t.length;
  }
  return total;
}

function rangeFor(block: HTMLElement, start: number, end: number) {
  const nodes = textNodes(block);
  let pos = 0;
  const r = document.createRange();
  let started = false;
  for (const t of nodes) {
    const next = pos + t.length;
    if (!started && start <= next) {
      r.setStart(t, Math.max(0, start - pos));
      started = true;
    }
    if (started && end <= next) {
      r.setEnd(t, Math.max(0, end - pos));
      return r;
    }
    pos = next;
  }
  return started ? r : null;
}

type Box = { id: string; rects: { x: number; y: number; w: number; h: number }[]; a: Annotation };

export function AnnotationLayer({
  container,
  annotations,
  classId,
  taskId,
  canAnnotate,
  me,
  forceVisibility,
  learnerUidFor,
  codes,
  itemId,
}: {
  container: RefObject<HTMLElement>;
  annotations: Annotation[];
  classId: string;
  taskId: string;
  canAnnotate: boolean;
  me: { uid: string; name: string; teacher: boolean };
  forceVisibility?: 'private'; // discussion feedback: always private to one learner
  learnerUidFor?: (bk: string) => string | undefined; // which learner a block belongs to
  itemId?: string; // the lesson: somebody named with @ in a comment the class sees is told
  codes?: Code[]; // correction codes offered in the toolbar
}) {
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [sel, setSel] = useState<{ bk: string; start: number; end: number; quote: string; x: number; y: number; sx: number; sy: number } | null>(null);
  // The highlight under the pointer: its small menu (colour, who sees it, remove).
  const [hover, setHover] = useState<string | null>(null);
  const hoverOff = useRef(0);
  const [vis, setVis] = useState<'class' | 'private'>(forceVisibility ?? 'class');
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ n: number; bk: string; start: number; end: number; quote: string } | null>(null), key = `task:${classId}/${taskId}`, [text, setNow] = useState(() => unsentIn({ key }, 'draft'));
  const setText = (t: string) => { keepUnsent({ key }, 'draft', t); setNow(t); };
  useEffect(() => { setDraft(null); setNow(unsentIn({ key }, 'draft')); setOpen(null); }, [key]);
  const [root, setRoot] = useState<HTMLElement | null>(null);
  useEffect(() => { const t = window.setTimeout(() => setRoot(container.current), 0); return () => window.clearTimeout(t); });
  const layer = useRef<HTMLDivElement>(null);
  const list = annotations.filter((a) => a.target === 'task' && a.taskId === taskId);

  const measure = useCallback(() => {
    const root = container.current;
    if (!root) return;
    const base = root.getBoundingClientRect(), z = zoomOf(root);
    const out: Box[] = [];
    for (const a of list) {
      const block = root.querySelector(`[data-bk="${CSS.escape(a.bk ?? '')}"]`) as HTMLElement | null;
      if (!block) continue;
      const r = rangeFor(block, a.start, a.end);
      if (!r) continue;
      const rects = [...r.getClientRects()].filter((x) => x.width > 1).map((x) => ({ x: (x.left - base.left) / z + root.scrollLeft, y: (x.top - base.top) / z + root.scrollTop, w: x.width / z, h: x.height / z }));
      if (rects.length) out.push({ id: a.id, rects, a });
    }
    setBoxes(out);
  }, [container, list.map((a) => a.id + a.start + a.end).join()]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    // The container's ref is set after this layer mounts, so measure on the next frame too.
    const raf = requestAnimationFrame(measure);
    const t = window.setInterval(measure, 800); // content can change (answers, reveals)
    let ro: ResizeObserver | null = null;
    const attach = window.setTimeout(() => {
      if (container.current) {
        ro = new ResizeObserver(() => measure());
        ro.observe(container.current);
        container.current.addEventListener('scroll', measure, true);
      }
    }, 0);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(t);
      window.clearTimeout(attach);
      ro?.disconnect();
      container.current?.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  }, [measure, container]);

  // Teacher selects text: show the annotation toolbar.
  useEffect(() => {
    if (!canAnnotate) return;
    const root = container.current;
    if (!root) return;
    const up = (e: MouseEvent) => {
      // Clicks in the annotation menus are not new selections.
      if ((e.target as HTMLElement).closest?.('.ann-tools, .ann-hov, .cx-layer')) return;
      window.setTimeout(() => {
        const s = window.getSelection();
        if (!s || s.isCollapsed || !s.rangeCount) return setSel(null);
        const r = s.getRangeAt(0);
        const a = (r.startContainer.nodeType === 1 ? (r.startContainer as Element) : r.startContainer.parentElement)?.closest('[data-bk]') as HTMLElement | null;
        const b = (r.endContainer.nodeType === 1 ? (r.endContainer as Element) : r.endContainer.parentElement)?.closest('[data-bk]') as HTMLElement | null;
        if (!a || a !== b || !root.contains(a)) return setSel(null);
        const start = offsetIn(a, r.startContainer, r.startOffset);
        const end = offsetIn(a, r.endContainer, r.endOffset);
        if (end <= start) return setSel(null);
        const rect = r.getBoundingClientRect();
        const base = root.getBoundingClientRect(), z = zoomOf(root);
        setSel({ bk: a.dataset.bk!, start, end, quote: r.toString().slice(0, 200), x: (rect.left - base.left + rect.width / 2) / z + root.scrollLeft, y: (rect.top - base.top) / z + root.scrollTop, sx: rect.left + rect.width / 2, sy: rect.top });
      }, 0);
    };
    root.addEventListener('mouseup', up);
    return () => root.removeEventListener('mouseup', up);
  }, [canAnnotate, container]);

  // Which highlight the pointer is on (the layer itself lets clicks through to the text).
  useEffect(() => {
    if (!canAnnotate) return;
    const root = container.current;
    if (!root) return;
    const mv = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest?.('.ann-hov')) return window.clearTimeout(hoverOff.current);
      const base = root.getBoundingClientRect(), z = zoomOf(root);
      const x = (e.clientX - base.left) / z + root.scrollLeft;
      const y = (e.clientY - base.top) / z + root.scrollTop;
      const hit = boxes.find((b) => b.a.kind !== 'comment' && b.rects.some((r) => x >= r.x - 2 && x <= r.x + r.w + 2 && y >= r.y - 2 && y <= r.y + r.h + 2));
      window.clearTimeout(hoverOff.current);
      if (hit) setHover(hit.id);
      else hoverOff.current = window.setTimeout(() => setHover(null), 350);
    };
    root.addEventListener('mousemove', mv);
    return () => root.removeEventListener('mousemove', mv);
  }, [canAnnotate, container, boxes]);

  async function make(kind: Annotation['kind'], color?: AnnColor, comment?: string, code?: string, on: { bk: string; start: number; end: number; quote: string } | null = sel) {
    if (!on) return;
    await addAnnotation(classId, {
      taskId,
      target: 'task',
      bk: on.bk,
      start: on.start,
      end: on.end,
      quote: on.quote,
      kind,
      ...(color ? { color } : {}),
      ...(code ? { code } : {}),
      visibility: forceVisibility ?? vis,
      ...(learnerUidFor?.(on.bk) ? { learnerUid: learnerUidFor(on.bk) } : {}),
      replies: comment ? [{ by: me.uid, name: me.name, text: comment, at: Date.now(), teacher: true }] : [],
    });
    setSel(null);
    window.getSelection()?.removeAllRanges();
  }

  // Comments, and the conversations on codes and highlights, open on their words.
  const mine = useAuth().profile, mates = useClassPeople(itemId ? classId : '', '', me.teacher, mine?.role === 'learner' ? mine.learnerId : undefined);
  const said = (t: string) => { const who = itemId ? namedIn(t, mates, me.uid) : []; if (who.length) tellClass(classId, { uid: me.uid, name: me.name }, who, { what: 'in a comment on a task', text: t, itemId: itemId!, taskId }); };
  const linesFor = (a: { bk?: string; start: number; end: number }) => { const block = root?.querySelector(`[data-bk="${CSS.escape(a.bk ?? '')}"]`) as HTMLElement | null, r = block && rangeFor(block, a.start, a.end); return r ? joinLines(r.getClientRects()) : []; };
  const talks = list.filter((a) => a.kind === 'comment' || a.replies.length > 0);
  // Only people who can see the comment can be named in it.
  const shown = draft ? (forceVisibility ?? vis) === 'class' : talks.find((a) => a.id === open)?.visibility !== 'private';
  const whoSees = (shared: boolean, flip?: () => void) => forceVisibility ? <p className="cx-who-sees">Only you and this learner see it.</p> : flip
    ? <button type="button" className={'cx-btn cx-who-sees' + (shared ? ' on' : '')} aria-pressed={shared} onMouseDown={(e) => e.preventDefault()} onClick={flip}><UiIcon name={shared ? 'groups' : 'lock'} size={15} /> {shared ? 'The class sees it' : 'Only teachers see it'}</button>
    : null;
  const end = () => { setDraft(null); setText(''); };
  const place: Place = {
    key, me: { id: me.uid, name: me.name }, people: itemId && shown ? mates : [], draft, text, setText, cancel: end, canReply: true, light: true, chosen: null, begin: () => {}, open, setOpen,
    notes: talks.map((a) => ({ id: a.id, colour: paperOf(a.replies[0]?.by ?? ''), quote: a.quote, said: a.replies.length ? a.replies.map((r, i) => ({ key: String(i), id: r.by, name: r.name, text: r.text, at: r.at, mayDelete: canAnnotate && i === 0 })) : [{ key: '0', id: '', name: 'Teacher', text: '', at: a.at?.toMillis?.() ?? Date.now(), mayDelete: canAnnotate }] })),
    send: (t) => { const d = draft!; end(); void make('comment', undefined, t, undefined, d).then(() => { if (shown) said(t); }, () => { setDraft(d); setText(t); void tell('We couldn’t save your comment. Check your connection and try again. Your words are still here.'); }); },
    linesOf: (id) => { const a = id === 'draft' ? draft : talks.find((x) => x.id === id); return a ? linesFor(a) : []; },
    ground: () => { const sheet = (root!.closest('.frame-inner, .lesson-paper, .dc-op, .wn') ?? root!).getBoundingClientRect(), box = root!.getBoundingClientRect(), ends = [...root!.querySelectorAll('[data-bk]')].map((e) => e.getBoundingClientRect().right), text = { left: box.left, top: box.top, bottom: box.bottom, right: ends.length ? Math.min(box.right, Math.max(...ends)) : box.right }; return { sheet, text, limit: document.documentElement.clientWidth }; },
    typing: {}, setTyping: () => {}, back: () => {},
    reply: (id, t) => replyTo(classId, id, { by: me.uid, name: me.name, text: t, at: Date.now(), ...(me.teacher ? { teacher: true } : {}) }).then(() => { if (shown) said(t); return true; }, () => { void tell('We couldn’t save your comment. Check your connection and try again. Your words are still here.'); return false; }),
    remove: canAnnotate ? (id) => { setOpen(null); removeMark(classId, talks.find((a) => a.id === id)!); } : undefined,
    extra: canAnnotate ? (id) => { if (id === 'draft') return whoSees((forceVisibility ?? vis) === 'class', () => setVis((v) => (v === 'class' ? 'private' : 'class'))); const a = talks.find((x) => x.id === id), shared = a?.visibility !== 'private'; return whoSees(shared, () => void updateAnnotation(classId, id, { visibility: shared ? 'private' : 'class' })); } : undefined,
  };
  return (
    <div className="ann-layer" ref={layer} aria-hidden={false}>
      {boxes.filter((b) => b.a.kind !== 'comment').map((b) =>
        b.rects.map((r, i) => {
          const c = colorOf(b.a.color);
          const marker = b.a.kind === 'highlight';
          // Marker style: a little lower and shorter than the line, with soft uneven ends.
          const st = marker ? { left: r.x - 1.5, top: r.y + r.h * 0.3, width: r.w + 3, height: r.h * 0.62, background: c.bg, ...(b.a.visibility !== 'private' ? { boxShadow: `inset 0 -2px 0 ${c.line}` } : {}) } : { left: r.x, top: r.y, width: r.w, height: r.h };
          return <span key={b.id + i} className={'ann-mark k-' + b.a.kind + (b.a.visibility === 'private' ? ' private' : ' shared') + (hover === b.id ? ' hov' : '')} style={st} />;
        }),
      )}
      {boxes
        .filter((b) => b.a.kind === 'code' && b.a.code)
        .map((b) => (
          <i key={'k' + b.id} className="ann-code-tag" style={{ left: b.rects[b.rects.length - 1].x + b.rects[b.rects.length - 1].w, top: b.rects[b.rects.length - 1].y - 10 }} title={b.a.replies[0]?.text}>
            {b.a.code}
          </i>
        ))}
      {canAnnotate &&
        (() => {
          const b = boxes.find((x) => x.id === hover);
          if (!b) return null;
          const last = b.rects[b.rects.length - 1];
          const shared = b.a.visibility !== 'private';
          return (
            <span className="ann-hov" style={{ left: last.x + last.w + 4, top: last.y - 30 }} onMouseEnter={() => window.clearTimeout(hoverOff.current)} onMouseLeave={() => (hoverOff.current = window.setTimeout(() => setHover(null), 300))} onMouseDown={(e) => e.preventDefault()}>
              {b.a.kind === 'highlight' &&
                COLORS.map((c) => (
                  <button key={c.key} type="button" className={'ann-sw sm' + ((b.a.color ?? 'yellow') === c.key ? ' on' : '')} style={{ background: c.bg }} aria-label={'Colour ' + c.key} onClick={() => updateAnnotation(classId, b.id, { color: c.key })} />
                ))}
              {!forceVisibility && (
                <button type="button" className={'ann-btn vis' + (shared ? ' on' : '')} title={shared ? 'The class sees this. Click to keep it to yourself.' : 'Learners don’t see this. Click to show the class.'} onClick={() => updateAnnotation(classId, b.id, { visibility: shared ? 'private' : 'class' })}>
                  {shared ? 'Class sees it' : 'Teachers only'}
                </button>
              )}
              <button type="button" className="ann-btn del" aria-label="Remove" title="Remove" onClick={() => (removeMark(classId, b.a), setHover(null))}>
                ×
              </button>
            </span>
          );
        })()}
      {root && <OnPage place={place} host={root} scroller={scrollerOf(root)} />}
      {sel && canAnnotate && (
        createPortal(
        <div className="ann-tools" style={{ position: 'fixed', left: Math.max(150, Math.min(window.innerWidth - 150, sel.sx)), top: Math.max(56, sel.sy) }} onMouseDown={(e) => e.preventDefault()}>
          {COLORS.map((c) => (
            <button key={c.key} type="button" className="ann-sw" style={{ background: c.bg }} title={'Highlight ' + c.key} onClick={() => make('highlight', c.key)} />
          ))}
          <button type="button" className="ann-btn" title="Underline" onClick={() => make('underline')}>
            <u>U</u>
          </button>
          <button type="button" className="ann-btn" title="Comment" onClick={() => { setDraft({ n: Date.now(), bk: sel.bk, start: sel.start, end: sel.end, quote: sel.quote }); setOpen(null); setSel(null); window.getSelection()?.removeAllRanges(); }}>
            Comment
          </button>
          {codes?.map((c) => (
            <button key={c.code} type="button" className="ann-btn ann-code-btn" title={c.meaning} onClick={() => make('code', undefined, c.meaning, c.code)}>
              {c.code}
            </button>
          ))}
          <button type="button" className={'ann-btn vis'} title="Who sees it" disabled={!!forceVisibility} onClick={() => setVis((v) => (v === 'class' ? 'private' : 'class'))}>
            {forceVisibility ? 'Private' : vis === 'class' ? 'Class sees it' : 'Teachers only'}
          </button>
        </div>,
        document.body,
        )
      )}
    </div>
  );
}
