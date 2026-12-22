import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityStage } from './ActivityStage';
import { initialActivity } from './state';
import { plainText, type ActivityConfig, type ActivityItem } from './model';
import { savePrivateActivityPicture } from './privatePictures';
import { preparePicture } from '../editor/PackNode';

// A board game in the lesson editor: the board learners see, at its fixed size. Clicked, any square takes
// typing where it is, with a small bar for what kind of square it is. Start and Finish stay where they are.

type Square = { special: string | null; move?: number };
const KINDS: [string | null, string][] = [[null, 'Talk'], ['back', 'Go back'], ['miss', 'Miss a turn'], ['again', 'Roll again']];
const textOf = (item?: ActivityItem) => (item ? item.title || plainText(item.content) : '');
const fixed = (item?: ActivityItem) => item?.special === 'start' || item?.special === 'finish';

export function BoardTyping({ c, people, classId, active, select, onText, onSquare, onPicture }: {
  c: ActivityConfig;
  people: { id: string; name: string }[];
  classId: string;
  active: boolean;
  select: () => void;
  onText: (n: number, text: string) => void;
  onSquare: (n: number, patch: Square) => void;
  onPicture: (n: number, picture: ActivityItem['picture']) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [box, setBox] = useState<{ top: number; left: number; width: number; height: number; font: string } | null>(null);
  const [note, setNote] = useState('');
  const file = useRef<HTMLInputElement>(null);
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

  // Where the square being typed on is, inside the board.
  useLayoutEffect(() => {
    if (editing === null || !host.current) { setBox(null); return; }
    const place = () => {
      const sq = host.current?.querySelector<HTMLElement>(`[data-sq="${editing}"]`);
      if (!sq || !host.current) return;
      const a = host.current.getBoundingClientRect(), r = sq.getBoundingClientRect();
      const words = sq.querySelector('.ca-sq-text');
      setBox({ top: r.top - a.top, left: r.left - a.left, width: r.width, height: r.height, font: words ? getComputedStyle(words).fontSize : '14px' });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(host.current);
    const sq = host.current.querySelector<HTMLElement>(`[data-sq="${editing}"]`);
    if (sq) ro.observe(sq);
    return () => ro.disconnect();
  }, [editing, c.items.length, c.settings.boardStyle]);
  useEffect(() => { if (editing !== null) requestAnimationFrame(() => { const f = field.current; if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } }); }, [editing]);

  // Each square can be reached with the keyboard: Tab to it, Enter to type on it.
  useEffect(() => {
    const el = host.current; if (!el) return;
    el.querySelectorAll<HTMLElement>('[data-sq]').forEach((sq) => {
      const n = Number(sq.dataset.sq), it = c.items[n];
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
    try { onPicture(editing, { src: await savePrivateActivityPicture(classId, await preparePicture(f)), alt: '', fit: 'cover' }); setNote(''); }
    catch { setNote('We couldn’t add that picture. Try again. Your square is still here.'); }
  };

  if (!look) return null;
  return (
    <div ref={host} className={'ca-board-typing' + (active ? ' is-active' : '')}
      onMouseDown={(e) => {
        if (!active) return;
        const t = e.target as HTMLElement;
        if (t.closest('.ca-sq-edit, .ca-sq-bar')) return;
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
          <div className="ca-sq-bar" role="toolbar" aria-label={`Square ${editing + 1}`} style={{ left: box.left, top: Math.max(0, box.top - 44) }}>
            <span className="el-bseg" role="radiogroup" aria-label="Kind of square">
              {KINDS.map(([k, label]) => <button key={label} type="button" role="radio" aria-checked={(item.special ?? null) === k} className={'ne-btn' + ((item.special ?? null) === k ? ' on' : '')} onMouseDown={(e) => e.preventDefault()} onClick={() => onSquare(editing, { special: k, ...(k === 'back' ? { move: item.move || 2 } : {}) })}>{label}</button>)}
            </span>
            {item.special === 'back' && <label className="ca-sq-move">Squares<input type="number" min={1} max={48} value={item.move ?? 2} onChange={(e) => onSquare(editing, { special: 'back', move: Math.max(1, Math.min(48, Number(e.target.value) || 2)) })} /></label>}
            <button type="button" className="el-toggle" onMouseDown={(e) => e.preventDefault()} onClick={() => (item.picture?.src ? onPicture(editing, undefined) : file.current?.click())}>{item.picture?.src ? 'Remove picture' : 'Picture'}</button>
            <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void addPicture(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
          <textarea ref={field} data-autogrow="off" data-own-escape="" className="ca-sq-edit" aria-label={`Words on square ${editing + 1}`} value={draft} placeholder="Type a question or topic"
            style={{ left: box.left, top: box.top, width: box.width, height: box.height, fontSize: box.font }}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => commit()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); close(editing + 1); }
              else if (e.key === 'Tab') { e.preventDefault(); close(editing + (e.shiftKey ? -1 : 1)); }
              else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const n = editing; close(); requestAnimationFrame(() => host.current?.querySelector<HTMLElement>(`[data-sq="${n}"]`)?.focus()); }
            }} />
          {note && <p className={note.endsWith('…') ? 'hint ca-sq-note' : 'error small ca-sq-note'} role="status" style={{ left: box.left, top: box.top + box.height + 4 }}>{note}</p>}
        </>
      )}
    </div>
  );
}
