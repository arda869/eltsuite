import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Chevron } from '../components/Chevron';
import { ActivityStage } from './ActivityStage';
import { learnerLook, locateParts, ONE_CARD_KINDS, partNoun, textColumns, useChosenPart, type Part } from './activityParts';
import './activity-typing.css';
import { hasEditPoint, takeEditPoint } from './editPoint';
import type { ActivityConfig } from './model';

// Any activity in the lesson editor, drawn as a learner sees it, at rest and while editing. Clicked, the words
// of a card, square or question take typing where they are; the edit window beside it has the rest. It is the
// board game's way (BoardTyping.tsx) for every other kind: one component, whatever the activity.

type Box = Part & { top: number; left: number; width: number; height: number; font: string; align: string; label: string };
const same = (a: Box[], b: Box[]) => a.length === b.length && a.every((x, i) => { const y = b[i]; return x.row === y.row && x.key === y.key && Math.abs(x.top - y.top) < 1 && Math.abs(x.left - y.left) < 1 && Math.abs(x.width - y.width) < 1 && Math.abs(x.height - y.height) < 1 && x.font === y.font && x.label === y.label; });

export function ActivityTyping({ c, half, classId, active, chosen, select, onChoose, onText, onAdd }: {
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
  onAdd: () => void;
}) {
  const host = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [editing, setEditing] = useState<Part | null>(null);
  const [draft, setDraft] = useState('');
  const oneCard = ONE_CARD_KINDS.includes(c.kind);
  const row = Math.max(0, Math.min(c.items.length - 1, chosen?.row ?? 0));
  const cols = useMemo(() => textColumns(c.kind), [c.kind]);
  const key = JSON.stringify(c);
  const look = useMemo(() => learnerLook(c, { half, row: oneCard ? row : 0 }), [key, half, oneCard ? row : 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const textOf = (p: Part) => { const item = c.items[p.row], col = cols.find(x => x.key === p.key); return item && col ? col.get(item) : ''; };
  const noun = partNoun(c.kind);

  // Where each part's words are, inside this box. Measured again whenever the look changes size or content.
  useLayoutEffect(() => {
    const root = stage.current, frame = host.current;
    if (!root || !frame || !active) { setBoxes(b => (b.length ? [] : b)); return; }
    let raf = 0;
    const measure = () => {
      const a = frame.getBoundingClientRect();
      const wanted = c.items.flatMap((item, n) => (oneCard && n !== row ? [] : cols.map(col => ({ row: n, key: col.key, text: col.get(item) }))));
      const next = locateParts(root, wanted).map((f): Box => {
        // A list's type is its lines' type.
        const r = f.rect(), cs = getComputedStyle((f.words.firstElementChild as HTMLElement | null) ?? f.words);
        const col = cols.find(x => x.key === f.key);
        return { row: f.row, key: f.key, top: r.top - a.top, left: r.left - a.left, width: r.width, height: r.height, font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize}/${cs.lineHeight} ${cs.fontFamily}`, align: cs.textAlign, label: `${col?.label ?? 'Words'}, ${noun} ${f.row + 1}: ${col?.get(c.items[f.row]) ?? ''}. Press Enter to type on it.` };
      });
      // In reading order, so Tab and Enter go the way the eye does.
      next.sort((x, y) => (Math.abs(x.top - y.top) > 8 ? x.top - y.top : x.left - y.left));
      setBoxes(b => (same(b, next) ? b : next));
    };
    const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure); };
    measure();
    const ro = new ResizeObserver(soon); ro.observe(frame); ro.observe(root);
    const mo = new MutationObserver(soon); mo.observe(root, { childList: true, subtree: true, characterData: true });
    return () => { cancelAnimationFrame(raf); ro.disconnect(); mo.disconnect(); };
  }, [active, key, half, row, oneCard]); // eslint-disable-line react-hooks/exhaustive-deps

  const commit = () => { if (editing && draft.trim() !== textOf(editing).trim()) onText(editing, draft.trim()); };
  const open = (p: Part) => { if (editing) commit(); select(); onChoose(p); setEditing(p); setDraft(textOf(p)); };
  const close = () => { commit(); setEditing(null); };
  useEffect(() => { if (!active && editing) close(); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (editing) requestAnimationFrame(() => { const f = field.current; if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } }); }, [editing?.row, editing?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const at = editing && boxes.find(b => b.row === editing.row && b.key === editing.key);
  const step = (by: number) => {
    if (!editing) return;
    const i = boxes.findIndex(b => b.row === editing.row && b.key === editing.key), next = boxes[i + by];
    if (i < 0 || !next) close(); else open(next);
  };
  const show = (n: number) => { if (editing) close(); select(); onChoose({ row: n, key: cols[0]?.key ?? 'title' }); };

  // The click that started editing the task opens the words under it.
  useEffect(() => {
    if (!active || !boxes.length || !hasEditPoint() || !host.current) return;
    const a = host.current.getBoundingClientRect(), p = takeEditPoint();
    const hit = p && boxes.find(b => p.x >= a.left + b.left && p.x <= a.left + b.left + b.width && p.y >= a.top + b.top - 4 && p.y <= a.top + b.top + b.height + 4);
    if (hit) open(hit);
  }, [active, boxes]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!look) return null;
  return (
    <div ref={host} className={'ca-typing' + (active ? ' is-active' : '')} data-kind={c.kind}>
      <div ref={stage} className="ca-typing-look ca-rest-stage" {...{ inert: '' }}>
        <ActivityStage classId={classId} teacher={look.teacher} config={look.config} state={look.state} selfId={look.selfId} send={() => {}} />
      </div>
      {active && oneCard && c.items.length > 0 && (
        <div className="ca-typing-cards" role="group" aria-label={`Which ${noun} you see`}>
          <button type="button" className="ne-btn" aria-label={`The ${noun} before`} disabled={row <= 0} onClick={() => show(row - 1)}><Chevron className="ca-chev-before" /></button>
          <span aria-live="polite">{noun[0].toUpperCase() + noun.slice(1)} {row + 1} of {c.items.length}</span>
          <button type="button" className="ne-btn" aria-label={`The next ${noun}`} disabled={row >= c.items.length - 1} onClick={() => show(row + 1)}><Chevron className="ca-chev-next" /></button>
          <button type="button" className="ne-btn ca-typing-add" onClick={() => { if (editing) close(); select(); onAdd(); }}>Add a {noun}</button>
        </div>
      )}
      {active && boxes.map(b => (!editing || b.row !== editing.row || b.key !== editing.key) && (
        <button key={`${b.row}:${b.key}`} type="button" className={'ca-part' + (chosen && chosen.row === b.row ? ' is-chosen' : '')} aria-label={b.label} data-part={`${b.row}:${b.key}`}
          style={{ top: b.top, left: b.left, width: b.width, height: b.height }}
          onMouseDown={e => e.preventDefault()} onClick={() => open(b)} />
      ))}
      {active && editing && at && (
        <textarea ref={field} data-autogrow="off" data-own-escape="" className="ca-part-edit" aria-label={`${cols.find(x => x.key === editing.key)?.label ?? 'Words'}, ${noun} ${editing.row + 1}`} value={draft}
          placeholder={cols.find(x => x.key === editing.key)?.placeholder}
          style={{ top: at.top - 4, left: at.left - 12, width: at.width + 24, minHeight: at.height + 8, font: at.font, textAlign: at.align as 'left' | 'center' | 'right' }}
          onChange={e => setDraft(e.target.value)}
          onBlur={() => commit()}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); step(1); }
            else if (e.key === 'Tab') { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
            else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const p = editing; close(); requestAnimationFrame(() => host.current?.querySelector<HTMLElement>(`[data-part="${p.row}:${p.key}"]`)?.focus()); }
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
  if (!look) return null;
  return (
    <div className="ca ca-typed"><div className="ca-typing" data-kind={c.kind}>
      <div className="ca-typing-look ca-rest-stage" {...{ inert: '' }}>
        <ActivityStage classId={classId} teacher={look.teacher} config={look.config} state={look.state} selfId={look.selfId} send={() => {}} />
      </div>
    </div></div>
  );
}
