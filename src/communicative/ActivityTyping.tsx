import { settingsWords } from '../lib/useMedia';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { ActivityStage } from './ActivityStage';
import { counterLabel } from './counters';
import { emptyNote, learnerLook, listOf, listOne, listWords, locateParts, markTiles, MISSING, ONE_CARD_KINDS, partNoun, shownMissing, textColumns, useChosenPart, WHOLE, wholeWords, type Part, type Spot, type Wanted } from './activityParts';
import './activity-typing.css';
import { hasEditPoint, peekEditPoint, takeEditPoint } from './editPoint';
import type { ActivityConfig, ActivitySettings } from './model';
import { LEAST_PICTURE, promptFits } from './players';
import { thingToWrite } from './paperShapes';
import { useLessonMode } from '../lib/lessonModeContext';
import { playsOnScreen } from '../lib/lessonMode';

// Any activity in the lesson editor, drawn as a learner sees it, at rest and while editing. Clicked, the words
// of a card, square or question take typing where they are; the edit window beside it has the rest. It is the
// board game's way (BoardTyping.tsx) for every other kind: one component, whatever the activity.

type Box = Spot & { top: number; left: number; width: number; height: number; room: { top: number; left: number; width: number; height: number }; pad: { top: number; left: number; right: number }; /** Words that start part of the way along a line, after others: how far. */ indent: number; font: string; spacing: string; transform: string; align: 'left' | 'center' | 'right'; label: string };
const near = (a: number, b: number) => Math.abs(a - b) < 1;
const same = (a: Box[], b: Box[]) => a.length === b.length && a.every((x, i) => { const y = b[i]; return x.row === y.row && x.key === y.key && x.i === y.i && near(x.top, y.top) && near(x.left, y.left) && near(x.width, y.width) && near(x.height, y.height) && near(x.room.left, y.room.left) && near(x.room.width, y.room.width) && near(x.pad.top, y.pad.top) && x.font === y.font && x.align === y.align && x.label === y.label; });
const isSpot = (a: Spot | null | undefined, b: Spot) => !!a && a.row === b.row && a.key === b.key && a.i === b.i;
const spotId = (s: Spot) => `${s.row}:${s.key}` + (s.i === undefined ? '' : `:${s.i}`);
/** The smallest a look is drawn, next to its live teaching size. */
const LEAST_DRAWN = 0.6;
/** How large a look is drawn when it shows a page at a time. */
const PAGED_DRAWN = 0.8;

/**
 * The room the look has: from its top to the foot of the task's frame, less a fixed space under it (the
 * buttons that come with editing), so it is the same at rest and while editing. The look then fits itself to
 * it, as it does in a live lesson (players.tsx: useFitFrame, FitBox). Off on a phone and where nothing bounds
 * the height: the look takes the height it needs.
 */
/** Nothing on the look is played or tabbed to in the editor, except its page arrows where it shows a page at a time. */
function useStillLook(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const still = () => { for (const part of el.querySelectorAll<HTMLElement>('.fb-view, .as-side, .ca-stage-main > :not(.fb), .ca-typing-frame > .ca > :not(.ca-fit-main)')) if (!part.hasAttribute('inert')) part.setAttribute('inert', ''); };
    // Where the look is longer than its frame (a narrow window), the frame scrolls, so the keyboard can reach it to scroll.
    const reach = () => { const f = el.querySelector<HTMLElement>('.ca-typing-frame'); if (!f) return; const over = f.scrollHeight - f.clientHeight, scrolls = over > 2, want = scrolls ? '' : 'hidden'; /* A pixel or two of rounding is not something to scroll. */ if (f.style.overflowY !== want) f.style.overflowY = want; if (scrolls) { f.tabIndex = 0; f.setAttribute('role', 'group'); f.setAttribute('aria-label', 'The activity as learners see it'); } else { f.removeAttribute('tabindex'); f.removeAttribute('role'); f.removeAttribute('aria-label'); } };
    const both = () => { still(); reach(); };
    both();
    const mo = new MutationObserver(both); mo.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
    const ro = new ResizeObserver(reach); ro.observe(el);
    return () => { mo.disconnect(); ro.disconnect(); };
  }, [ref]);
}

function useLookRoom(ref: RefObject<HTMLElement | null>, under: number, fills = true) {
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const view = el.ownerDocument.defaultView ?? window;
    let frame: HTMLElement | null = null;
    for (let up = el.parentElement; up && up !== el.ownerDocument.documentElement; up = up.parentElement) {
      if (/(auto|scroll)/.test(view.getComputedStyle(up).overflowY)) { frame = up; break; }
    }
    let last = -1, raf = 0;
    const measure = () => {
      raf = 0;
      if (!frame || view.innerWidth < 760) { if (last !== 0) { last = 0; el.style.removeProperty('height'); el.style.removeProperty('--look-z'); el.style.removeProperty('--look-tall'); el.removeAttribute('data-room'); } return; }
      // A chosen block is lifted a little (element-bar.css): its place is where it sits when it is not.
      let lift = 0;
      for (let up: HTMLElement | null = el; up && up !== frame; up = up.parentElement) if (up.classList.contains('el-lift')) lift += parseFloat(view.getComputedStyle(up).top) || 0;
      const top = el.getBoundingClientRect().top - lift - frame.getBoundingClientRect().top + frame.scrollTop - frame.clientTop;
      const room = Math.max(260, Math.floor(frame.clientHeight - top - under));
      // The largest size at which all of it fits: laid out in a taller room, step by step, and drawn that much
      // smaller. What does not fit even at LEAST_DRAWN shows a page at a time (FitBox), drawn at PAGED_DRAWN.
      const holder = el.querySelector<HTMLElement>('.ca-typing-frame'), stage = holder?.querySelector<HTMLElement>(':scope > .ca[data-fit]') ?? null;
      if (!fills) {
        el.style.height = ''; el.removeAttribute('data-room');
        const own = holder?.scrollHeight ?? 0;
        // Its frame has 8 px of its own around it once it is drawn smaller (activity-typing.css).
        if (own <= room) { last = own; el.style.removeProperty('--look-z'); el.style.removeProperty('--look-tall'); return; }
        last = room * 10000 + own; el.style.height = room + 'px'; el.style.setProperty('--look-z', String(room / (own + 16))); el.style.setProperty('--look-tall', own + 16 + 'px'); el.setAttribute('data-room', ''); return;
      }
      const apply = (tall: number) => { el.style.height = room + 'px'; el.style.setProperty('--look-z', String(room / tall)); el.style.setProperty('--look-tall', tall + 'px'); el.setAttribute('data-room', ''); };
      let tall = room;
      if (stage && holder) {
        const inners = [...el.querySelectorAll<HTMLElement>('.fb-inner')], saved = inners.map(i => i.style.cssText), fit = stage.style.getPropertyValue('--ca-fit');
        for (const i of inners) { i.style.zoom = ''; i.style.height = ''; i.style.columnWidth = ''; i.style.columnGap = ''; i.style.columnFill = ''; if (i.querySelector('[data-gives-way]')) i.style.setProperty('--pic-tall', LEAST_PICTURE + 'px'); }
        // The words beside the activity (what to do) must have their room too, at the least size they are drawn.
        const asides = [...el.querySelectorAll<HTMLElement>('.as-side .prc-text')].map(w => [w, w.style.fontSize] as const); for (const [w] of asides) w.style.fontSize = '14px';
        const whole = () => asides.every(([w]) => promptFits(w));
        // Small words FitBox made larger are measured at their own size, or each fitting would change the other's answer.
        const grown = [...el.querySelectorAll<HTMLElement>('[data-min-type]')].map(w => [w, w.style.fontSize] as const); for (const [w] of grown) w.style.fontSize = '';
        const pad = parseFloat(view.getComputedStyle(holder).paddingTop) + parseFloat(view.getComputedStyle(holder).paddingBottom) || 0;
        const fitted = () => inners.every(i => i.offsetHeight * 0.885 <= (i.parentElement?.clientHeight ?? 0) + 1);
        for (let z = 1; ; z -= 0.04) {
          tall = Math.round(room / z);
          apply(tall); stage.style.setProperty('--ca-fit', tall - pad + 'px');
          // What the activity's own fitting takes up is allowed for (FitBox draws up to an eighth smaller).
          if (fitted() && whole()) break;
          // Too much for one screen at any size worth reading: a page at a time, at a size that reads well.
          if (z - 0.04 < LEAST_DRAWN) { if (!fitted()) tall = Math.round(room / PAGED_DRAWN); break; }
        }
        inners.forEach((i, n) => { i.style.cssText = saved[n]; }); for (const [w, size] of [...grown, ...asides]) w.style.fontSize = size;
        if (fit) stage.style.setProperty('--ca-fit', fit); else stage.style.removeProperty('--ca-fit');
      }
      last = room * 10000 + tall; apply(tall);
    };
    const ask = () => { if (!raf) raf = view.requestAnimationFrame(measure); };
    measure();
    const ro = new ResizeObserver(ask);
    if (frame) { ro.observe(frame); for (let up = el.parentElement; up && up !== frame; up = up.parentElement) ro.observe(up); }
    // The activity's own words and cards change its size; so does the stage starting to fit (data-fit).
    const mo = new MutationObserver(ask); mo.observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-fit'] });
    view.addEventListener('resize', ask);
    const late = view.setTimeout(ask, 400);
    return () => { ro.disconnect(); mo.disconnect(); view.removeEventListener('resize', ask); view.clearTimeout(late); if (raf) view.cancelAnimationFrame(raf); };
  }, [ref, under, fills]);
}
/** A timer is one thing in the lesson's text, as tall as it is: it takes only that much of the task's room, and is drawn smaller where there is less. */
const takesRoom = (c: ActivityConfig) => c.kind !== 'speaking';
/** The space kept under the look: the line a teacher can type on after it, and the frame's foot. */
const UNDER_LOOK = 80;

export function ActivityTyping({ c, half, classId, active, chosen, select, onChoose, onText, onWhole }: {
  c: ActivityConfig;
  half?: 'A' | 'B';
  classId: string;
  /** The teacher is editing it: its words can be clicked and typed on. */
  active: boolean;
  chosen: Part | null;
  /** Chooses the activity in the lesson, so its edit window opens. */
  select: () => void;
  onChoose: (part: Part | null) => void;
  onText: (part: Part, text: string) => void;
  /** Words that belong to the whole activity were typed (the ends of a line, a time). */
  onWhole: (patch: Partial<ActivitySettings>) => void;
}) {
  const paper = !playsOnScreen(useLessonMode() ?? 'online');
  const host = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [editing, setEditing] = useState<Spot | null>(null);
  const [draft, setDraft] = useState('');
  const oneCard = ONE_CARD_KINDS.includes(c.kind);
  const row = Math.max(0, Math.min(c.items.length - 1, chosen?.row ?? 0));
  const cols = useMemo(() => textColumns(c.kind), [c.kind]);
  const key = JSON.stringify(c);
  const look = useMemo(() => learnerLook(c, { half, row: oneCard ? row : 0 }), [key, half, oneCard ? row : 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const own = useMemo(() => wholeWords(c), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const whole = (p: Part) => { if (p.row === WHOLE) return (w => w?.saved ?? w?.shown ?? '')(own.find(w => w.key === p.key)); const item = c.items[p.row], col = cols.find(x => x.key === p.key); return item && col ? col.get(item) : ''; };
  const textOf = (p: Spot) => (p.i === undefined ? whole(p) : listWords(p.key, whole(p))[p.i] ?? '');
  const noun = partNoun(c.kind);
  useLookRoom(stage, UNDER_LOOK, takesRoom(c));
  useStillLook(stage);

  // Where each part's words are, inside this box. Measured again whenever the look changes size or content.
  useLayoutEffect(() => {
    const root = stage.current, frame = host.current;
    if (!root || !frame || !active) { setBoxes(b => (b.length ? [] : b)); return; }
    let raf = 0;
    const measure = () => {
      const a = frame.getBoundingClientRect(), seen = root.getBoundingClientRect();
      if (c.kind === 'tiles') markTiles(root, c);
      const wanted = c.items.flatMap((item, n) => (oneCard && n !== row ? [] : cols.flatMap((col): Wanted[] => {
        const text = col.get(item) || (shownMissing(c, item, col.key) ? MISSING : c.kind === 'counters' && item.special ? counterLabel(item) : '');
        // What to write is on the look without “Write” in front of it.
        if (c.kind === 'guessChart') return [{ row: n, key: col.key, text: thingToWrite(text) }];
        return listOf(col.key) ? listWords(col.key, text).map((word, i) => ({ row: n, key: col.key, i, text: word })) : [{ row: n, key: col.key, text, id: item.id }];
      })));
      wanted.unshift(...own.map((w): Wanted => ({ row: WHOLE, key: w.key, text: w.shown })));
      const next = locateParts(root, wanted).flatMap((f): Box[] => {
        const r = f.rect(), room = f.room(), t = f.text(), cs = getComputedStyle(f.words);
        // Drawn smaller than its own measures (a short room): the typing box's type is as large as it looks.
        const k = f.words.offsetHeight ? f.words.getBoundingClientRect().height / f.words.offsetHeight : 1, sized = (v: string) => (parseFloat(v) ? parseFloat(v) * k + 'px' : v);
        // Not on show (a later page of a long activity): it is edited in the list.
        const mx = (r.left + r.right) / 2, my = (r.top + r.bottom) / 2;
        const page = f.words.closest('.fb-view')?.getBoundingClientRect() ?? seen;
        if (mx < seen.left || mx > seen.right || my < seen.top || my > seen.bottom || mx < page.left || mx > page.right || my < page.top || my > page.bottom) return [];
        const col = cols.find(x => x.key === f.key), all = f.row === WHOLE ? own.find(w => w.key === f.key) : undefined;
        // The words keep their place: the same side, the same first line.
        const before = t.left - room.left, after = room.right - t.right;
        const line = (parseFloat(cs.lineHeight) || 0) * k, lines = Math.max(1, Math.round(t.height / (line || t.height || 1)));
        // Lines that fill their room start at the left, unless they are written in the middle.
        const align = Math.abs(before - after) <= 3 && !(lines > 1 && before <= 3 && /left|start/.test(cs.textAlign)) ? 'center' : before <= after + 3 ? 'left' : 'right';
        const lead = line ? Math.max(0, (line * lines - t.height) / 2) : 0;
        const text = all?.shown ?? col?.get(c.items[f.row]) ?? '';
        const label = all ? `${all.label}: ${text}. Press Enter to type on it.` : f.i === undefined ? `${col?.label ?? 'Words'}, ${noun} ${f.row + 1}: ${text}. Press Enter to type on it.` : `${col?.label ?? 'Words'}, ${listOne(c.kind, f.key)} ${f.i + 1}, ${noun} ${f.row + 1}: ${listWords(f.key, text)[f.i] ?? ''}. Press Enter to type on it.`;
        return [{ row: f.row, key: f.key, i: f.i, top: r.top - a.top, left: r.left - a.left, width: r.width, height: r.height,
          room: { top: room.top - a.top, left: room.left - a.left, width: room.width, height: room.height },
          indent: f.words.dataset.typedItem && cs.display === 'inline' ? Math.max(0, Math.round((f.words.getClientRects()[0]?.left ?? t.left) - t.left)) : 0,
          pad: { top: Math.max(0, t.top - room.top - lead), left: Math.max(0, before), right: Math.max(0, after) },
          font: `${cs.fontStyle} ${cs.fontWeight} ${sized(cs.fontSize)}/${sized(cs.lineHeight)} ${cs.fontFamily}`, spacing: sized(cs.letterSpacing), transform: cs.textTransform, align, label }];
      });
      // In reading order, so Tab and Enter go the way the eye does.
      next.sort((x, y) => (Math.abs(x.top - y.top) > 8 ? x.top - y.top : x.left - y.left));
      setBoxes(b => (same(b, next) ? b : next));
    };
    const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure); };
    measure();
    const ro = new ResizeObserver(soon); ro.observe(frame); ro.observe(root);
    const mo = new MutationObserver(soon); mo.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style', 'data-fit'] });
    // Another page of a long activity: its words are the ones that take typing now.
    const turned = () => { window.setTimeout(soon, 60); window.setTimeout(soon, 400); };
    root.addEventListener('scroll', turned, true); root.addEventListener('click', turned);
    // A card that arrives with a movement is measured where it comes to rest.
    root.addEventListener('animationend', soon, true); root.addEventListener('transitionend', soon, true);
    // A picture that loads late, a font, the look settling into its size: the places are kept true without waiting for a change in the page.
    const tick = window.setInterval(measure, 500);
    return () => { window.clearInterval(tick); cancelAnimationFrame(raf); ro.disconnect(); mo.disconnect(); root.removeEventListener('scroll', turned, true); root.removeEventListener('click', turned); root.removeEventListener('animationend', soon, true); root.removeEventListener('transitionend', soon, true); };
  }, [active, key, half, row, oneCard]); // eslint-disable-line react-hooks/exhaustive-deps

  // A word of a list is written back into its list; an empty one goes away.
  const commit = () => {
    if (!editing || draft.trim() === textOf(editing).trim()) return;
    if (editing.row === WHOLE) return onWhole(own.find(w => w.key === editing.key)?.set(draft.trim()) ?? {});
    if (editing.i === undefined) return onText(editing, draft.trim());
    const words = listWords(editing.key, whole(editing)); words[Math.min(editing.i, words.length)] = draft.trim();
    onText({ row: editing.row, key: editing.key }, words.filter(Boolean).join(listOf(editing.key)?.join ?? ', '));
  };
  const open = (p: Spot, text?: string) => { if (editing) commit(); select(); if (p.row !== WHOLE) onChoose({ row: p.row, key: p.key }); setEditing(p); setDraft(text ?? textOf(p)); };
  const close = () => { commit(); setEditing(null); };
  // Written in the edit window instead: the typing box shows the new words, and goes when another part is chosen there.
  const typing = () => !!field.current && document.activeElement === field.current, saved = editing ? textOf(editing) : '';
  useEffect(() => { if (editing && !typing()) setDraft(saved); }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (editing && !typing() && chosen?.row !== editing.row) setEditing(null); }, [chosen?.row]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!active && editing) close(); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  // Where the typing box goes. A word being added to a list has no place yet: the line under the last one.
  const found = editing && boxes.find(b => isSpot(editing, b));
  const last = editing && editing.i !== undefined && !found ? boxes.filter(b => b.row === editing.row && b.key === editing.key && b.i !== undefined).sort((x, y) => (y.i ?? 0) - (x.i ?? 0))[0] : null;
  const at: Box | null = found || (last ? { ...last, i: editing!.i, top: last.top + last.height, room: { ...last.room, top: last.room.top + last.height } } : null);
  useLayoutEffect(() => { const f = editing && at ? field.current : null; if (f && document.activeElement !== f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } }, [editing?.row, editing?.key, editing?.i, !!at]); // eslint-disable-line react-hooks/exhaustive-deps
  // Words typed after others on their line: the ones before them stay in sight, so only the words themselves give way.
  const after = !!at?.indent && !!editing && !!c.items[editing.row];
  useLayoutEffect(() => {
    const words = after ? stage.current?.querySelector<HTMLElement>(`[data-typed-item="${CSS.escape(`${c.items[editing!.row].id}:${editing!.key}`)}"]`) : null; if (!words) return;
    words.style.visibility = 'hidden'; return () => { words.style.visibility = ''; };
  }, [after, editing?.row, editing?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  // The typing box grows down with its words, never sideways out of its card.
  useLayoutEffect(() => { const f = field.current; if (!f || !at) return; f.style.height = 'auto'; f.style.height = Math.max(at.room.height, f.scrollHeight) + 'px'; }, [draft, at?.room.height, at?.room.width, at?.font]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = (by: number, add = false) => {
    if (!editing) return;
    // Snap shows one matching card at a time: the others are typed at the right.
    if (editing.i !== undefined && c.kind !== 'snap') {
      // In a list: the next word, or a new one after the last. An emptied word goes, and the ones after it move up.
      const words = listWords(editing.key, whole(editing)), gone = !draft.trim() && editing.i < words.length, here = draft.trim() ? editing.i + 1 : editing.i;
      const to = by > 0 ? (gone ? editing.i : editing.i + 1) : editing.i - 1;
      const text = by > 0 ? words[editing.i + 1] : words[to];
      if (to >= 0 && text !== undefined) return open({ ...editing, i: to }, text);
      if (by > 0 && add && draft.trim() && here < (listOf(editing.key)?.most ?? 5)) return open({ ...editing, i: here }, '');
    }
    const i = boxes.findIndex(b => isSpot(editing, b));
    const from = i >= 0 ? i : by > 0 ? boxes.length : -1, next = boxes[from + by];
    if (!next || (editing.i !== undefined && next.row === editing.row && next.key === editing.key)) close(); else open(next);
  };

  // The click that started editing the task opens the words under it.
  useEffect(() => {
    if (!active || !boxes.length || !hasEditPoint() || !host.current) return;
    const a = host.current.getBoundingClientRect(), p = peekEditPoint();
    // A little above or below the words counts too; where two are close together, the nearer one.
    const off = (b: Box) => Math.abs(p!.y - (a.top + b.top + b.height / 2)) / (b.height || 1);
    const hit = p && boxes.filter(b => p.x >= a.left + b.left && p.x <= a.left + b.left + b.width && p.y >= a.top + b.top - 4 && p.y <= a.top + b.top + b.height + 4).sort((x, y) => off(x) - off(y))[0];
    if (hit) { takeEditPoint(); open(hit); }
  }, [active, boxes]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!look) return null;
  const fieldLabel = editing?.row === WHOLE ? own.find(w => w.key === editing.key)?.label ?? 'Words' : editing ? `${cols.find(x => x.key === editing.key)?.label ?? 'Words'}${editing.i === undefined ? '' : `, ${listOne(c.kind, editing.key)} ${editing.i + 1}`}, ${noun} ${editing.row + 1}` : '';
  return (
    <div ref={host} className={'ca-typing' + (active ? ' is-active' : '')} data-kind={c.kind} data-paper={paper ? '' : undefined}>
      <div ref={stage} className="ca-typing-look ca-rest-stage">
        <div className="ca-typing-zoom"><div className="ca-typing-frame">
          <ActivityStage fit classId={classId} teacher={look.teacher} config={look.config} state={look.state} selfId={look.selfId} send={() => {}} emptyNote={settingsWords(emptyNote(c.kind))} />
        </div></div>
      </div>
      {active && boxes.map(b => !isSpot(editing, b) && (
        <button key={spotId(b)} type="button" className={'ca-part' + (chosen && !oneCard && chosen.row === b.row ? ' is-chosen' : '')} aria-label={b.label} data-part={spotId(b)}
          style={{ top: b.top, left: b.left, width: b.width, height: b.height }}
          onMouseDown={e => e.preventDefault()} onClick={() => open(b)} />
      ))}
      {active && editing && at && (
        <textarea ref={field} rows={1} data-autogrow="off" data-own-escape="" className="ca-part-edit" aria-label={fieldLabel} value={draft}
          placeholder={c.items[editing.row]?.special ? '' : editing.i === undefined ? cols.find(x => x.key === editing.key)?.placeholder : c.kind === 'snap' ? 'A card that matches' : `Another ${listOne(c.kind, editing.key)}`}
          style={{ top: at.room.top, left: at.room.left, width: at.room.width, minHeight: at.room.height, font: at.font, letterSpacing: at.spacing, textTransform: at.transform as 'none', textAlign: at.align, ...(at.indent ? { textIndent: at.indent, background: 'none' } : {}),
            paddingTop: at.pad.top, paddingLeft: at.align === 'left' ? at.pad.left : at.align === 'center' ? Math.min(at.pad.left, 4) : 4, paddingRight: at.align === 'right' ? at.pad.right : at.align === 'center' ? Math.min(at.pad.right, 4) : 4 }}
          onChange={e => setDraft(editing.i === undefined ? e.target.value : e.target.value.replace(new RegExp(listOf(editing.key)?.split.source ?? '\\n', 'g'), editing.key === 'useful' ? ' ' : ''))}
          onBlur={() => commit()}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); step(1, true); }
            else if (e.key === 'Tab') { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
            else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const p = editing; close(); requestAnimationFrame(() => (host.current?.querySelector<HTMLElement>(`[data-part="${spotId(p)}"]`) ?? host.current?.querySelector<HTMLElement>(`[data-part^="${p.row}:${p.key}"]`))?.focus()); }
          }} />
      )}
    </div>
  );
}

/** The same look while the task is at rest in the lesson editor: nothing can be clicked or typed. */
export default function ActivityAtRest({ c, half, classId }: { c: ActivityConfig; half?: 'A' | 'B'; classId: string }) {
  const chosen = useChosenPart(c.id);
  const row = ONE_CARD_KINDS.includes(c.kind) ? Math.max(0, Math.min(c.items.length - 1, chosen?.row ?? 0)) : 0;
  const key = JSON.stringify(c);
  const look = useMemo(() => learnerLook(c, { half, row }), [key, half, row]); // eslint-disable-line react-hooks/exhaustive-deps
  const paper = !playsOnScreen(useLessonMode() ?? 'online');
  const stage = useRef<HTMLDivElement>(null);
  useLookRoom(stage, UNDER_LOOK, takesRoom(c));
  useStillLook(stage);
  if (!look) return null;
  return (
    <div className="ca ca-typed"><div className="ca-typing" data-kind={c.kind} data-paper={paper ? '' : undefined}>
      <div ref={stage} className="ca-typing-look ca-rest-stage">
        <div className="ca-typing-zoom"><div className="ca-typing-frame">
          <ActivityStage fit classId={classId} teacher={look.teacher} config={look.config} state={look.state} selfId={look.selfId} send={() => {}} emptyNote={settingsWords(emptyNote(c.kind))} />
        </div></div>
      </div>
    </div></div>
  );
}
