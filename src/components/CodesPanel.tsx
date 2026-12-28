import { createContext, useContext, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import './live-panel.css';

// The correction codes beside the writing, always there while a teacher marks it. Words are chosen first; a press on a
// code puts it on them. The words are in one part of the window and the codes in another, so the block they share
// (MarkBlock) says where the codes go.
type Side = { el: HTMLElement | null; setEl: (el: HTMLElement | null) => void; short: boolean };
const CodeSide = createContext<Side | null>(null);

/** One piece of writing with its marks. `short`: the marks need the room, so a code shows without its meaning. */
export function MarkBlock({ on, short = false, children }: { /** false on a phone, where the codes are in the note. */ on: boolean; short?: boolean; children: ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const side = useMemo(() => (on ? { el, setEl, short } : null), [on, el, short]);
  return <CodeSide.Provider value={side}><div className="mark-block">{children}</div></CodeSide.Provider>;
}
/** Where the codes go. */
export function CodesHere() { const side = useContext(CodeSide); return side ? <div ref={side.setEl} className="mk-codes-at" /> : null; }
export const useCodeSide = () => useContext(CodeSide);

const shortly = (meaning: string) => meaning.replace(/\s*\(.*$/, '').replace(/ of language$/, '');
export type CodeGive = { code: string; meaning: string; give: () => void };
/** `ready`: words are chosen. Without them a press adds nothing, and a line above the codes says what to do first. */
export function CodesPanel({ side, codes, ready, onComment, onLeave, first }: { side: Side; codes: CodeGive[]; ready: boolean; onComment: () => void; /** Back to the words. */ onLeave: () => void; first: Ref<HTMLButtonElement> }) {
  const [at, setAt] = useState(0), [asked, setAsked] = useState(false), list = useRef<HTMLDivElement>(null);
  if (!side.el) return null;
  // One stop for Tab; the arrows go from code to code.
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return onLeave(); }
    const all = [...list.current!.querySelectorAll('button')], across = side.short ? 1 : 2, by = ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: across, ArrowUp: -across } as Record<string, number>)[e.key];
    if (!by) return;
    e.preventDefault();
    const next = all[all.indexOf(document.activeElement as HTMLButtonElement) + by];
    if (next) { setAt(all.indexOf(next)); next.focus(); }
  };
  const press = (run: () => void) => () => { if (ready) { setAsked(false); run(); } else setAsked(true); };
  // The words stay chosen when a button is pressed with the mouse.
  const keep = (e: React.MouseEvent) => e.preventDefault();
  return createPortal(
    <section className={'mk-codes' + (ready ? ' is-ready' : '') + (side.short ? ' letters-only' : '')} aria-label="Codes">
      <b>Codes</b>
      <p className={asked && !ready ? 'hint' : 'sr-only'} role="status">{ready ? 'Press a code to put it on the words.' : asked ? 'Select words first, then press a code.' : ''}</p>
      <div ref={list} className="mk-codes-all" role="group" aria-label="Correction codes" onKeyDown={key}>
        {codes.map((c, i) => (
          <button key={c.code} ref={i === 0 ? first : undefined} type="button" tabIndex={i === Math.min(at, codes.length - 1) ? 0 : -1} aria-disabled={!ready} className={c.code.length > 5 ? 'plain' : c.code === '✓' ? 'good' : undefined}
            aria-label={c.meaning} data-tip={side.short || c.meaning !== shortly(c.meaning) ? c.meaning : undefined} onFocus={() => setAt(i)} onMouseDown={keep} onClick={press(c.give)}>
            <b>{c.code}</b>{!side.short && c.code.length <= 5 && <span>{shortly(c.meaning)}</span>}
          </button>
        ))}
      </div>
      <button type="button" className="btn" aria-disabled={!ready} onMouseDown={keep} onClick={press(onComment)}>Comment on these words</button>
    </section>, side.el);
}
