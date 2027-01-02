import { useEffect, useRef, type ClipboardEvent } from 'react';
import type { JSONContent } from '@tiptap/core';
import { CardField } from '../editor/RichAttrField';
import { UiIcon } from '../components/UiIcon';
import { showUndo } from '../components/UndoToast';
import { PictureOf, ReadySets } from './ClassicFields';
import { docWords, keptDoc, pictureAt, placeDoc, shortDoc, UNFAIR, unfair, withPlace, withWords } from './dress';
import type { MiniGame, MiniItem } from './model';
import { pastedRows, useOneStep } from './pasted';
import { MOST_ANSWERS, partsOf, withPart } from './prizeRules';

// The questions of Top prize and Double up: each with a box for the question, one for the right answer and one for each
// wrong one. They are kept in one line, the right answer first (prizeRules.ts, partsOf); a teacher never sees that.

type Fields = { game: MiniGame; onChange: (g: MiniGame) => void; space?: string; /** The most questions a game holds. */ most: number; /** Which of them won’t be in the game, in words. */ left: string; /** Pasted lines too long for a box. */ long: (lines: string[], most: number) => void };
const LONG = 200, ANSWER = 80;
const NAMES = ['Right answer', 'Wrong answer', 'Wrong answer', 'Wrong answer'];
const empty = (): MiniItem => ({ w: '', c: '' });

export function QuizFields({ game, onChange, space, most, left, long: tooLong }: Fields) {
  const { items } = game, list = useRef<HTMLOListElement>(null), now = useRef(game), goTo = useRef<number | null>(null);
  now.current = game;
  const focus = (row: number, box: number) => list.current?.children[row]?.querySelectorAll<HTMLElement>('[data-part]')[box]?.focus();
  useEffect(() => { if (goTo.current !== null) { focus(goTo.current, 0); goTo.current = null; } }, [items.length]);
  const put = (next: MiniItem[]) => onChange({ ...now.current, items: next.slice(0, most) });
  const once = useOneStep(() => now.current.items, put);
  const swap = (i: number, it: MiniItem) => put(now.current.items.map((x, k) => (k === i ? it : x)));
  // The words stay plain, and their formatting is kept beside them (dress.ts): the question’s, and that of each answer in its place.
  const type = (i: number, box: number, doc: JSONContent | null | undefined, text: string) => {
    const it = now.current.items[i], long = box ? ANSWER : LONG; if (!it) return;
    const kept = doc && docWords(doc).length > long ? shortDoc(doc, long) : doc, words = kept ? docWords(kept) : text.slice(0, long);
    swap(i, box ? withPlace(it, box - 1, words, kept, withPart) : withWords(it, 'c', words, kept));
  };
  const add = () => { goTo.current = items.length; put([...items, empty()]); };
  const remove = (i: number) => {
    const gone = items[i], name = gone.c.trim() || partsOf(gone.w)[0]?.trim() || `Question ${i + 1}`;
    if (items.length > 1) goTo.current = Math.min(i, items.length - 2); put(items.filter((_, k) => k !== i));
    if (gone.c.trim() || gone.w.trim() || gone.p || gone.cp) showUndo(`Deleted “${name}”.`, () => put([...now.current.items.slice(0, i), gone, ...now.current.items.slice(i)]));
  };
  const key = (e: KeyboardEvent, i: number, box: number) => {
    if (e.key !== 'Enter' || e.isComposing) return false; e.preventDefault();
    if (box < MOST_ANSWERS) focus(i, box + 1); else if (i < items.length - 1) focus(i + 1, 0); else if (items.length < most) add();
    return true;
  };
  // Rows from a spreadsheet: a question, its right answer, then wrong ones.
  const paste = (e: ClipboardEvent, i: number, box: number) => {
    // “question = right | wrong”, where no line has a tab.
    const text = e.clipboardData.getData('text/plain'), all = pastedRows(text).map((r) => (text.includes('\t') ? r : r.flatMap((x, k) => (k ? x.split('|').map((y) => y.trim()) : [x]))));
    if (all.length < 2 && (all[0]?.length ?? 0) < 2) return; e.preventDefault(); e.stopPropagation();
    const over = (r: string[]) => r.findIndex((x, j) => x.length > (box + j ? ANSWER : LONG)), rows = all.filter((r) => over(r) < 0), out = all.filter((r) => over(r) >= 0);
    tooLong(out.map((r) => r[over(r)]), out.some((r) => box + over(r)) ? ANSWER : LONG);
    if (!rows.length) return;
    const next = [...items];
    rows.forEach((r, k) => { let it = next[i + k] ?? empty(); r.slice(0, MOST_ANSWERS + 1 - box).forEach((x, j) => { it = box + j ? withPlace(it, box + j - 1, x.slice(0, ANSWER), null, withPart) : withWords(it, 'c', x.slice(0, LONG)); }); next[i + k] = it; });
    once.step(next.slice(0, most));
  };
  return (
    <div className="mini-words mini-quiz-rows" data-rows="" onKeyDownCapture={once.onKeyDownCapture}>
      <ReadySets game={game} onChange={onChange} />
      <p className="hint">Type a question, its right answer and up to three wrong ones. Use ___ for a gap. If you leave out the wrong ones, the game uses right answers from your other questions. You can also paste from a spreadsheet: the question, the right answer, then the wrong ones.</p>
      <ol ref={list}>
        {items.map((x, i) => {
          const parts = partsOf(x.w), wrong = UNFAIR[unfair(game.game, x)];
          const box = (n: number, label: string) => {
            const name = `${label}${n > 1 ? ` ${n - 1}` : ''}, question ${i + 1}`, side = n ? 'w' : 'c', k = n ? n - 1 : 0, words = n ? parts[k] ?? '' : x.c;
            return <>
              <CardField tools="marks" lazy ownUndo label={name} placeholder={label} name={name} fieldAttrs={{ 'data-part': n ? (n === 1 ? 'right' : 'wrong') : 'c', 'data-one-line': '' }} doc={n ? placeDoc(x, k) : keptDoc(x, 'c')} text={words} onChange={(doc, text) => type(i, n, doc, text)} onKey={(e) => key(e, i, n)} />
              {(!n || words.trim() || pictureAt(x, 'w', k)) && <PictureOf item={x} game={game.game} side={side} k={k} name={n ? words.trim() || label.toLowerCase() : `question ${i + 1}`} space={space} onChange={(it) => swap(i, it)} />}
            </>;
          };
          return (
            <li key={i} data-row="">
              <span className="mini-n" aria-hidden="true">{i + 1}</span>
              <span className="mini-pair">
                <span className="mini-box is-question" onPasteCapture={(e) => paste(e, i, 0)}>{box(0, 'Question')}</span>
                {NAMES.map((label, k) => (
                  <span key={k} className={'mini-box ' + (k ? 'is-wrong' : 'is-right')} onPasteCapture={(e) => paste(e, i, k + 1)}>
                    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d={k ? 'M7 7l10 10M17 7L7 17' : 'M5 12.5l4.5 4.5L19 7.5'} /></svg>
                    {box(k + 1, label)}
                  </span>
                ))}
                {wrong && <span className="mini-unfair" role="status">{wrong}</span>}
              </span>
              <button type="button" className="mini-x" data-row-remove="" tabIndex={-1} aria-label={`Delete question ${i + 1}`} data-tip="Delete" onClick={() => remove(i)}><UiIcon name="trash" size={16} /></button>
            </li>
          );
        })}
      </ol>
      <button type="button" className="btn small-btn" data-row-add="" disabled={items.length >= most} onClick={add}><UiIcon name="plus" size={14} /> Add a question</button>
      {left && <p className="hint mini-left">{left}</p>}
      {items.length >= most && <p className="hint">A game can have {most} questions.</p>}
    </div>
  );
}
