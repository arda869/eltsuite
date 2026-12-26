import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { UiIcon } from '../components/UiIcon';
import { showUndo } from '../components/UndoToast';
import { PictureOf, ReadySets } from './ClassicFields';
import { pictureAt, withPicture } from './dress';
import type { MiniGame, MiniItem } from './model';
import { MOST_ANSWERS, partsOf, withPart } from './prizeRules';

// The questions of Top prize and Double or nothing: each with a box for the question, one for the right answer and one for each
// wrong one. They are kept in one line, the right answer first (prizeRules.ts, partsOf); a teacher never sees that.

type Fields = { game: MiniGame; onChange: (g: MiniGame) => void; space?: string; /** The most questions a game holds. */ most: number };
const LONG = 200, ANSWER = 80;
const NAMES = ['Right answer', 'Wrong answer', 'Wrong answer', 'Wrong answer'];
const empty = (): MiniItem => ({ w: '', c: '' });

export function QuizFields({ game, onChange, space, most }: Fields) {
  const { items } = game, list = useRef<HTMLOListElement>(null), now = useRef(game), goTo = useRef<number | null>(null);
  now.current = game;
  const focus = (row: number, box: number) => list.current?.children[row]?.querySelectorAll<HTMLElement>('textarea')[box]?.focus();
  useEffect(() => { if (goTo.current !== null) { focus(goTo.current, 0); goTo.current = null; } }, [items.length]);
  const put = (next: MiniItem[]) => onChange({ ...now.current, items: next.slice(0, most) });
  const set = (i: number, patch: Partial<MiniItem>) => put(items.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  // What is typed in a box leaves the formatting of the other boxes of its row.
  const type = (i: number, box: number, v: string) => { const it = items[i], text = v.replace(/\n/g, ' '); if (box) set(i, { w: withPart(it.w, box - 1, text) }); else set(i, { c: text }); };
  const add = () => { goTo.current = items.length; put([...items, empty()]); };
  const remove = (i: number) => {
    const gone = items[i], name = gone.c.trim() || partsOf(gone.w)[0]?.trim();
    if (items.length > 1) goTo.current = Math.min(i, items.length - 2); put(items.filter((_, k) => k !== i));
    if (name) showUndo(`Deleted “${name}”.`, () => put([...now.current.items.slice(0, i), gone, ...now.current.items.slice(i)]));
  };
  const key = (e: KeyboardEvent, i: number, box: number) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return; e.preventDefault();
    if (box < MOST_ANSWERS) focus(i, box + 1); else if (i < items.length - 1) focus(i + 1, 0); else if (items.length < most) add();
  };
  // Rows from a spreadsheet: a question, its right answer, then wrong ones.
  const paste = (e: ClipboardEvent, i: number, box: number) => {
    const rows = e.clipboardData.getData('text/plain').replace(/\r/g, '').split('\n').filter((l) => l.trim()).map((l) => l.split('\t').map((x) => x.trim()));
    if (rows.length < 2 && (rows[0]?.length ?? 0) < 2) return; e.preventDefault();
    const next = [...items];
    rows.forEach((r, k) => { let it = next[i + k] ?? empty(); r.slice(0, MOST_ANSWERS + 1 - box).forEach((x, j) => { it = box + j ? { ...it, w: withPart(it.w, box + j - 1, x.slice(0, ANSWER)) } : { ...it, c: x.slice(0, LONG) }; }); next[i + k] = it; });
    put(next);
  };
  return (
    <div className="mini-words mini-quiz-rows">
      <ReadySets game={game} onChange={onChange} />
      <p className="hint">Type a question, its right answer and up to three wrong ones. Use ___ for a gap. Without wrong answers, right answers from your other questions are used. You can also paste from a spreadsheet: the question, the right answer, then the wrong ones.</p>
      <ol ref={list}>
        {items.map((x, i) => {
          const parts = partsOf(x.w), name = x.c.trim() || `question ${i + 1}`;
          const box = (n: number, label: string, v: string) => <textarea rows={1} data-part={n ? (n === 1 ? 'right' : 'wrong') : 'c'} aria-label={`${label}${n > 1 ? ` ${n - 1}` : ''}, question ${i + 1}`} placeholder={label} maxLength={n ? ANSWER : LONG} value={v} autoComplete="off" onChange={(e) => type(i, n, e.target.value)} onKeyDown={(e) => key(e, i, n)} onPaste={(e) => paste(e, i, n)} />;
          return (
            <li key={i}>
              <span className="mini-n" aria-hidden="true">{i + 1}</span>
              <span className="mini-pair">
                <span className="mini-box is-question"><PictureOf src={pictureAt(x, 'c') || undefined} name={name} space={space} onChange={(src) => put(items.map((y, k) => (k === i ? withPicture(y, 'c', 0, src) : y)))} />{box(0, 'Question', x.c)}</span>
                {NAMES.map((label, k) => (
                  <span key={k} className={'mini-box ' + (k ? 'is-wrong' : 'is-right')}>
                    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d={k ? 'M7 7l10 10M17 7L7 17' : 'M5 12.5l4.5 4.5L19 7.5'} /></svg>
                    {box(k + 1, label, parts[k] ?? '')}
                    {(parts[k]?.trim() || pictureAt(x, 'w', k)) && <PictureOf src={pictureAt(x, 'w', k) || undefined} name={parts[k]?.trim() || label.toLowerCase()} space={space} onChange={(src) => put(items.map((y, j) => (j === i ? withPicture(y, 'w', k, src) : y)))} />}
                  </span>
                ))}
              </span>
              <button type="button" className="mini-x" aria-label={`Delete question ${i + 1}`} data-tip="Delete" onClick={() => remove(i)}><UiIcon name="trash" size={16} /></button>
            </li>
          );
        })}
      </ol>
      <button type="button" className="btn small-btn" disabled={items.length >= most} onClick={add}><UiIcon name="plus" size={14} /> Add a question</button>
      {items.length >= most && <p className="hint">A game holds {most} questions.</p>}
    </div>
  );
}
