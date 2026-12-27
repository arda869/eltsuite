import { useEffect, useRef, useState } from 'react';
import { useBackCloses } from '../lib/backStep';
import { classMistakes, type MistakeRow } from '../../functions/ai/class-mistakes.js';
import { Avatar } from '../components/avatars';
import { createPortal } from 'react-dom';
import './check.css';

// “For your next lesson”: the most common mistakes in a class for one task, with who made them. It is counted here from the
// feedback that is already there (functions/ai/class-mistakes.js). It names learners, so only a teacher's page shows it.

export function ClassMistakes({ rows, many, what = 'The most common mistakes', onOpen }: { /** What it lists, when they aren’t mistakes. */ what?: string; /** One for each piece of work, from feedback made already. */ rows: MistakeRow[]; /** “texts”, “conversations”, “recordings”. */ many: string; /** Opens one learner's work. */ onOpen?: (uid: string) => void }) {
  const [open, setOpen] = useState<string | null>(null), [more, setMore] = useState(false), [board, setBoard] = useState(false);
  const found = classMistakes(rows, { examples: 4 }), shown = more ? found : found.slice(0, 4), learners = new Set(rows.map((r) => r.uid)).size;
  if (!rows.length) return null;
  const sentences = found.flatMap((m) => m.examples.slice(0, 2).filter((x) => x.fix)).filter((x, i, a) => a.findIndex((y) => y.quote === x.quote) === i).slice(0, 6);
  return (
    <section className="cmk" aria-label="For your next lesson">
      <h2>For your next lesson</h2>
      <p>{found.length ? `${what}, from ${rows.length} ${rows.length === 1 ? many.replace(/s$/, '') : many}. Only you see this.` : `No mistakes were noted in ${rows.length === 1 ? 'this ' + many.replace(/s$/, '') : `these ${rows.length} ${many}`}.`}</p>
      {shown.length > 0 && <ol>{shown.map((m) => {
        const on = open === m.label;
        return (
          <li key={m.label}>
            <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : m.label)}><b>{m.label}</b><span>{m.learners} of {learners} {learners === 1 ? 'learner' : 'learners'}</span></button>
            {on ? <><ul>{m.examples.map((x, i) => <li key={i}><span><q>{x.line || x.quote}</q>{x.fix && <b>{x.line ? `${x.quote} › ${x.fix}` : x.fix}</b>}</span>{onOpen ? <button type="button" className="btn link small" onClick={() => onOpen(x.uid)}>{x.name}</button> : <small>{x.name}</small>}</li>)}</ul>
              {m.who.length > 1 && <p className="cmk-who">{m.who.map((w) => <span key={w.uid}><Avatar name={w.name} size={24} />{w.name}</span>)}</p>}</>
              : <p>“{m.examples[0].quote}”{m.examples[0].fix && <> › <b>{m.examples[0].fix}</b></>}</p>}
          </li>
        );
      })}</ol>}
      {sentences.length > 1 && <button type="button" className="btn small-btn" onClick={() => setBoard(true)}>Show some to the class</button>}
      {board && <MistakeBoard sentences={sentences} many={many} onClose={() => setBoard(false)} />}
      {found.length > 4 && <button type="button" className="btn small-btn" onClick={() => setMore(!more)}>{more ? 'Show fewer' : `Show all ${found.length}`}</button>}
    </section>
  );
}

/** A few of their sentences on the whole screen, without names, for the class to put right together. */
function MistakeBoard({ sentences, many, onClose }: { sentences: { quote: string; fix: string; line: string }[]; many: string; onClose: () => void }) {
  const [answers, setAnswers] = useState(false), at = useRef<HTMLDivElement>(null);
  useBackCloses(true, onClose);
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null, key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    at.current?.focus(); document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('keydown', key, true); was?.focus?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div className="cmb" role="dialog" aria-modal="true" aria-label={`From your ${many}`} tabIndex={-1} ref={at}>
      <header><div><p>From your {many}</p><h1>What would you change?</h1></div><button type="button" className="btn" onClick={onClose}>Close</button></header>
      <ol>{sentences.map((x) => { const i = x.line.indexOf(x.quote); return <li key={x.quote}><span>{i < 0 ? <mark>{x.quote}</mark> : <>{x.line.slice(0, i)}<mark>{x.quote}</mark>{x.line.slice(i + x.quote.length)}</>}{answers && <b>{x.fix}</b>}</span></li>; })}</ol>
      <footer><button type="button" className="btn primary" onClick={() => setAnswers(!answers)}>{answers ? 'Hide the answers' : 'Show the answers'}</button></footer>
    </div>, document.body);
}
