import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityStage } from './ActivityStage';
import { initialActivity } from './state';
import { LOOK_PEOPLE } from './activityParts';
import { plainText, type ActivityConfig, type ActivityItem } from './model';
import { uploadActivityPicture } from '../lib/uploadPicture';
import { usePhotos } from '../components/phone/Photos';
import { whyNotPicture } from '../lib/picturePrepare';
import { SquarePart } from './boardSquarePart';
import { LEAST_FONT } from './boardFit';
import { hasEditPoint, peekEditPoint, takeEditPoint } from './editPoint';
import '../editor/element-bar.css';

// A board game in the lesson editor: the board learners see, at its fixed size. Clicked, any square takes
// typing where it is, and what kind of square it is is set in the tab beside the page (boardSquarePart.tsx). Start and Finish stay where they are.

// The square being typed on is lifted, and its words are typed exactly where they stand. When they no longer fit
// there (or the square shows no words: a long board's numbers, a special square), the box opens over the square.

type Rect = { top: number; left: number; width: number; height: number };
type Square = { special: string | null; move?: number };
const KINDS: [string | null, string][] = [[null, 'Talk'], ['back', 'Go back'], ['miss', 'Miss a turn'], ['again', 'Roll again']];
const textOf = (item?: ActivityItem) => (item ? item.title || plainText(item.content) : '');
const fixed = (item?: ActivityItem) => item?.special === 'start' || item?.special === 'finish';

export function BoardTyping({ c, people, classId, active, wake, select, onText, onSquare, onPicture }: {
  c: ActivityConfig;
  people: { id: string; name: string }[];
  classId: string;
  active: boolean;
  /** A square of the resting board was clicked: start typing on the board. */
  wake?: () => void;
  select: () => void;
  onText: (n: number, text: string) => void;
  onSquare: (n: number, patch: Square) => void;
  onPicture: (n: number, picture: ActivityItem['picture']) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [box, setBox] = useState<(Rect & { words: Rect | null; middle: boolean; font: number }) | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [note, setNote] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  const look = useMemo(() => { try { return initialActivity(c, people); } catch { return null; } }, [JSON.stringify(c)]); // eslint-disable-line react-hooks/exhaustive-deps
  const item = editing === null ? undefined : c.items[editing];

  const open = (n: number) => {
    if (n < 0 || n >= c.items.length || fixed(c.items[n])) return;
    select();
    setEditing(n);
    setDraft(textOf(c.items[n]));
    setNote('');
  };
  const commit = () => {
    if (editing !== null && draft !== textOf(c.items[editing])) onText(editing, draft.trim());
  };
  const close = (next: number | null = null) => {
    commit();
    if (next === null) { setEditing(null); return; }
    let n = next;
    while (n > 0 && n < c.items.length - 1 && fixed(c.items[n])) n++;
    if (n <= 0 || n >= c.items.length - 1) setEditing(null); else open(n);
  };
  useEffect(() => { if (!active) { commit(); setEditing(null); } }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  // The click that wakes the board opens the square under it, so one click is enough to start typing: here in the
  // editor, or on the whole task at rest (the board is then drawn first, at the size it has in the editor).
  const openAtPoint = useRef(() => {});
  openAtPoint.current = () => {
    const p = wake && hasEditPoint() ? peekEditPoint() : null;
    if (!p || !host.current) return;
    const hit = [...host.current.querySelectorAll<HTMLElement>('[data-sq]')].find((sq) => { const r = sq.getBoundingClientRect(); return p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom; });
    if (!hit) return;
    takeEditPoint();
    if (!active) wake!();
    open(Number(hit.dataset.sq));
  };
  useEffect(() => { if (active) openAtPoint.current(); }, [active]);
  useEffect(() => {
    if (!host.current) return;
    const ro = new ResizeObserver(() => openAtPoint.current());
    ro.observe(host.current);
    return () => ro.disconnect();
  }, []);

  // Where the square being typed on is, inside the board.
  useLayoutEffect(() => {
    if (editing === null || !host.current) { setBox(null); return; }
    const place = () => {
      const sq = host.current?.querySelector<HTMLElement>(`[data-sq="${editing}"]`);
      if (!sq || !host.current) return;
      const a = host.current.getBoundingClientRect(), r = sq.getBoundingClientRect();
      const in_ = (q: DOMRect): Rect => ({ top: q.top - a.top, left: q.left - a.left, width: q.width, height: q.height });
      const area = sq.querySelector<HTMLElement>('.ca-sq-words:not(.special *)'), text = area?.querySelector('.ca-sq-text');
      const now = { ...in_(r), words: area && text ? in_(area.getBoundingClientRect()) : null, middle: !!area?.classList.contains('middle'), font: text ? parseFloat(getComputedStyle(text).fontSize) : 15 };
      // A picture keeps its room above the words.
      if (now.words && area!.querySelector('.ca-pic')) { now.words.top += 30; now.words.height -= 30; }
      setBox(was => (JSON.stringify(was) === JSON.stringify(now) ? was : now));
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(host.current);
    const sq = host.current.querySelector<HTMLElement>(`[data-sq="${editing}"]`);
    if (sq) ro.observe(sq);
    // The board can lay its squares out again (a new word size) without the square changing size.
    const mo = new MutationObserver(place);
    mo.observe(host.current.querySelector('.ca-board-look')!, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class'] });
    return () => { ro.disconnect(); mo.disconnect(); };
  }, [editing, c.items.length, c.settings.boardStyle]);
  // The typing box: over the words, in their size, and a little smaller while they grow; then open over the square.
  useLayoutEffect(() => {
    const f = field.current, wrap = host.current; if (!f || !box || !wrap) return;
    const put = (r: Rect, font: number) => Object.assign(f.style, { top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px`, height: `${r.height}px`, fontSize: `${font}px` });
    const tall = () => { f.style.height = '0px'; return f.scrollHeight; };
    f.classList.remove('is-open');
    let inside = false;
    if (box.words) for (let font = box.font; font >= LEAST_FONT && !inside; font -= 0.5) {
      put(box.words, font);
      const h = tall();
      if (h > box.words.height + 1 || f.scrollWidth > f.clientWidth + 1) continue;
      inside = true;
      put({ ...box.words, top: box.words.top + (box.words.height - h) / (box.middle ? 2 : 1), height: h }, font);
    }
    let top = box.top;
    if (!inside) {
      f.classList.add('is-open');
      const width = Math.min(wrap.clientWidth, Math.max(box.width, 200)), left = Math.max(0, Math.min(box.left + box.width / 2 - width / 2, wrap.clientWidth - width));
      put({ top, left, width, height: 0 }, 15);
      const height = Math.min(wrap.clientHeight, Math.max(box.height, 84, tall() + 4));
      top = Math.max(0, Math.min(box.top + box.height / 2 - height / 2, wrap.clientHeight - height));
      put({ top, left, width, height }, 15);
    }
    if (bar.current) { bar.current.style.top = `${Math.max(0, top - 44)}px`; bar.current.style.left = `${Math.max(0, Math.min(box.left, wrap.clientWidth - bar.current.offsetWidth))}px`; }
  });
  useLayoutEffect(() => { const f = editing === null ? null : field.current; if (f) { f.focus({ preventScroll: true }); f.setSelectionRange(f.value.length, f.value.length); } }, [editing, !!box]); // eslint-disable-line react-hooks/exhaustive-deps

  // Each square can be reached with the keyboard: Tab to it, Enter to type on it.
  useEffect(() => {
    const el = host.current; if (!el) return;
    el.querySelectorAll<HTMLElement>('[data-sq]').forEach((sq) => {
      const n = Number(sq.dataset.sq), it = c.items[n];
      sq.toggleAttribute('data-editing', active && n === editing);
      if (active && !fixed(it)) {
        sq.tabIndex = 0; sq.setAttribute('role', 'button');
        sq.setAttribute('aria-label', `Square ${n + 1}: ${textOf(it) || 'empty'}. Press Enter to type on it.`);
      } else { sq.removeAttribute('tabindex'); sq.removeAttribute('role'); sq.removeAttribute('aria-label'); }
    });
  });

  const addPicture = async (f?: File) => {
    if (!f || editing === null) return;
    if (!classId) { setNote('Save the lesson in a class before adding a picture.'); return; }
    setNote('Uploading…');
    try { onPicture(editing, { src: await uploadActivityPicture(classId, f), alt: '', fit: 'cover' }); setNote(''); }
    catch (e) { setNote(whyNotPicture(e, 'We couldn’t add that picture. Try again. Your square is still here.')); }
  };

  const photos = usePhotos(([f]) => void addPicture(f), { title: 'Add a picture' });

  if (!look) return null;
  return (
    <div ref={host} className={'ca-board-typing' + (active ? ' is-active' : '')}
      onMouseDown={(e) => {
        const t = e.target as HTMLElement;
        // The square's settings and the photo sheet are drawn elsewhere on the page: a press there isn't on the board.
        if (!active || !e.currentTarget.contains(t)) return;
        if (t.closest('.ca-sq-edit')) return;
        const sq = t.closest<HTMLElement>('[data-sq]');
        e.preventDefault();
        if (sq) { if (editing !== null && Number(sq.dataset.sq) !== editing) commit(); open(Number(sq.dataset.sq)); }
        else close();
      }}
      onKeyDown={(e) => {
        const t = e.target as HTMLElement;
        if (e.key === 'Enter' && t.matches('[data-sq]')) { e.preventDefault(); open(Number(t.dataset.sq)); }
      }}>
      <div className={'ca-board-look' + (active ? '' : ' ca-rest-stage')} {...(active ? {} : { inert: '' })}>
        <ActivityStage classId={classId} teacher config={c} state={look} selfId="teacher" send={() => {}} />
      </div>
      {active && editing !== null && box && item && (
        <>
          <SquarePart n={editing}>
            <span className="el-bseg" role="radiogroup" aria-label="Kind of square">
              {KINDS.map(([k, label]) => <button key={label} type="button" role="radio" aria-checked={(item.special ?? null) === k} className={'ne-btn' + ((item.special ?? null) === k ? ' on' : '')} onMouseDown={(e) => e.preventDefault()} onClick={() => onSquare(editing, { special: k, ...(k === 'back' ? { move: item.move || 2 } : {}) })}>{label}</button>)}
            </span>
            {item.special === 'back' && <label className="ca-sq-move">Squares<input type="number" min={1} max={48} value={item.move ?? 2} onChange={(e) => onSquare(editing, { special: 'back', move: Math.max(1, Math.min(48, Number(e.target.value) || 2)) })} /></label>}
            <button type="button" className="el-toggle" onMouseDown={(e) => e.preventDefault()} onClick={() => (item.picture?.src ? onPicture(editing, undefined) : photos.open())}>{item.picture?.src ? 'Remove picture' : 'Picture'}</button>
          </SquarePart>
          <textarea ref={field} data-autogrow="off" data-own-escape="" className="ca-sq-edit" aria-label={`Words on square ${editing + 1}`} value={draft} placeholder="Type a question or topic"
            rows={1} onChange={(e) => setDraft(e.target.value)}
            onBlur={() => commit()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); close(editing + 1); }
              else if (e.key === 'Tab') { e.preventDefault(); close(editing + (e.shiftKey ? -1 : 1)); }
              else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const n = editing; close(); requestAnimationFrame(() => host.current?.querySelector<HTMLElement>(`[data-sq="${n}"]`)?.focus()); }
            }} />
          {note && <p className={note.endsWith('…') ? 'hint ca-sq-note' : 'error small ca-sq-note'} role="status" style={{ left: box.left, top: box.top + box.height + 4 }}>{note}</p>}
        </>
      )}
      {active && photos.fields}
    </div>
  );
}

const nothing = () => {};
/** The same board while the task is at rest in the lesson editor: nothing can be clicked or typed. */
export function BoardAtRest({ c, classId }: { c: ActivityConfig; classId: string }) {
  return <div className="ca ca-board-typed"><BoardTyping c={c} people={LOOK_PEOPLE} classId={classId} active={false} select={nothing} onText={nothing} onSquare={nothing} onPicture={nothing} /></div>;
}
