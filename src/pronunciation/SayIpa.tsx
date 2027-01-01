import { useEffect, useMemo, useRef, useState } from 'react';
import { UiIcon } from '../components/UiIcon';
import { Chart } from '../editor/Ipa';
import { ipaFor } from '../flash/suggest';
import { cleanWritten, lineText, phrasesOf, typedLines, type KeptSounds, type LineWord, type Phrase, type Piece, type Seg } from '../../functions/pronunciation/ipa.js';
import { plainWord, wordsOf } from '../../functions/pronunciation/areas.js';
import { keepWritten, type Where } from './checks';
import type { SayAttrs } from './model';
import { usePlay, type From } from './Sound';

// The recording in IPA, for the teacher only: how each phrase is usually said, and roughly how it sounded. It never goes to a
// learner, and what it is made from is kept where no learner can read it.

export function usePhrases(a: Pick<SayAttrs, 'text' | 'main'>, heard?: KeptSounds | null): Phrase[] | null {
  const [dict, setDict] = useState<{ text: string; of: Record<string, string> } | null>(null);
  useEffect(() => { let on = true; void ipaFor(wordsOf(a.text).map((w) => w.word)).then((of) => on && setDict({ text: a.text, of })); return () => { on = false; }; }, [a.text]);
  return useMemo(() => (dict?.text === a.text ? phrasesOf({ text: a.text, main: a.main, dict: dict.of, heard }) : null), [dict, a.text, a.main, heard]);
}

const Segs = ({ segs }: { segs: Seg[] }) => <>{segs.map((s, i) => { const t = (s.stress ? 'ˈ' : '') + s.t; return s.diff ? <b key={i} className="sy-diff">{t}</b> : s.ask ? <em key={i} title="Not sure">{t}</em> : t; })}</>;
/** One line, between slashes. The words the feedback is about, or the one the teacher clicked, are picked out in it. */
function Line({ line, picked }: { line: LineWord[]; picked: Set<number> }) {
  return <span className="sy-ipa-line" lang="en-fonipa">/{line.map((w, k) => <span key={w.i}><span className={(picked.has(w.i) ? 'on' : '') + (w.main ? ' main' : '')}>{w.spelled ?? (w.missing ? null : w.unclear ? <em title="We couldn’t hear this word well">…</em> : <Segs segs={w.segs} />)}</span>{k < line.length - 1 ? w.join || ' ' : ''}</span>)}/</span>;
}
const Typed = ({ pieces }: { pieces: Piece[] }) => <span className="sy-ipa-line" lang="en-fonipa">/{pieces.map((p, i) => (p.gap ? <span key={i}>{p.gap}</span> : p.bar ? <span key={i}>|</span> : <Segs key={i} segs={p.segs ?? []} />))}/</span>;

function Row({ phrases, usual, heard, typed, picked, from, pick }: { phrases: Phrase[]; usual: LineWord[]; heard?: LineWord[] | null; typed?: Piece[]; picked: Set<number>; from: From; pick: (i: number) => void }) {
  const { state, toggle } = usePlay(from), s = phrases[0].start, e = phrases.at(-1)!.end, words = phrases.flatMap((p) => p.words.map((w, k) => ({ w, i: p.from + k }))), name = words.map((x) => x.w).join(' ').replace(/[,.;:!?]+$/, '');
  return <li>
    {s !== undefined && e !== undefined ? <button type="button" className="sy-play" aria-label={state === 'on' ? 'Stop' : `Hear “${name}”`} onClick={() => void toggle({ s, e })}><UiIcon name={state === 'on' ? 'videoStop' : 'videoPlay'} size={16} /></button> : <span />}
    <div><p className="sy-ipa-words">{words.map((x) => <button key={x.i} type="button" aria-pressed={picked.has(x.i)} onClick={() => pick(x.i)}>{x.w}</button>)}</p>
      <dl><div><dt>Usual</dt><dd><Line line={usual} picked={picked} /></dd></div>
        {(typed || heard) && <div><dt>Sounded like</dt><dd>{typed ? <Typed pieces={typed} /> : <Line line={heard!} picked={picked} />}</dd></div>}</dl></div>
  </li>;
}

export function HowItSounded({ a, where, fileId, from, sounds, written, about }: { a: SayAttrs; where: Where; fileId: string; from: From; sounds?: KeptSounds; /** What the teacher wrote instead. */ written?: string; /** The words the feedback is about. */ about: string[] }) {
  const phrases = usePhrases(a, sounds), [own, setOwn] = useState<number | null>(null), [text, setText] = useState<string | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), input = useRef<HTMLInputElement>(null);
  useEffect(() => { setOwn(null); setText(null); setError(''); }, [fileId]);
  if (!phrases?.length) return null;
  const list = wordsOf(a.text), picked = new Set(own !== null ? [own] : list.flatMap((w, i) => (about.includes(w.word) ? [i] : []))), any = phrases.some((p) => p.heard);
  const pick = (i: number) => setOwn((was) => (was === i ? null : i));
  const start = () => { setText(written || (any ? phrases.map((p) => (p.heard ? lineText(p.heard) : '')).join(' | ') : '')); window.setTimeout(() => input.current?.focus(), 0); };
  const add = (sym: string) => { const el = input.current, now = text ?? '', x = el?.selectionStart ?? now.length, y = el?.selectionEnd ?? x; setText(now.slice(0, x) + sym + now.slice(y)); window.setTimeout(() => { el?.focus(); el?.setSelectionRange(x + sym.length, x + sym.length); }, 0); };
  const save = async (v: string) => { setBusy(true); setError(''); try { await keepWritten(where, fileId, cleanWritten(v)); setText(null); } catch (e) { console.error(e); setError('We couldn’t save your symbols. Check your connection and try again. They’re still here.'); } setBusy(false); };
  const rows = written ? typedLines(phrases, written) : null;
  return <section className="sy-ipa" aria-label="What we heard">
    <header><h3>What we heard</h3><small>Learners don’t see this</small>{text === null && <button type="button" className="btn small-btn" onClick={start}>{written || any ? 'Change the symbols' : 'Type what you hear'}</button>}</header>
    <ul>{rows ? rows.map((r, i) => <Row key={i} phrases={r.phrases} usual={r.usual} typed={r.heard} {...{ picked, from, pick }} />) : phrases.map((p) => <Row key={p.from} phrases={[p]} usual={p.usual} heard={p.heard} {...{ picked, from, pick }} />)}</ul>
    {text !== null && <div className="sy-ipa-edit"><label>What you hear<input ref={input} lang="en-fonipa" value={text} spellCheck={false} maxLength={600} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !busy) void save(text); }} /></label>
      <div onMouseDown={(e) => e.preventDefault()}><Chart accent="RP" onPick={add} marks={[['|', 'pause']]} /></div>
      <footer><button type="button" className="btn primary small-btn" disabled={busy} onClick={() => void save(text)}>{busy ? 'Saving…' : 'Save'}</button><button type="button" className="btn small-btn" onClick={() => setText(null)}>Cancel</button>{written && any && <button type="button" className="btn small-btn" disabled={busy} onClick={() => void save('')}>Use what we heard</button>}</footer></div>}
    {error && <p className="sy-poor" role="alert">{error}</p>}
    <p className="sy-hint">{written ? 'You wrote these symbols. ' : any ? 'The symbols are approximate. We only know English sounds, so a sound from another language shows as the nearest English one. ' : ''}Careful speech and natural linked speech are both correct.</p>
  </section>;
}

/** A word that was left alone, inside its phrase. */
export function PhraseWith({ phrases, word }: { phrases: Phrase[] | null; word: string }) {
  const p = phrases?.find((x) => x.heard && x.words.some((w, k) => plainWord(w) === word && !x.heard![k].unclear && x.heard![k].segs.some((s) => s.diff))) ?? phrases?.find((x) => x.heard && x.words.some((w) => plainWord(w) === word));
  if (!p) return null;
  const picked = new Set(p.words.flatMap((w, k) => (plainWord(w) === word ? [p.from + k] : [])));
  return <span className="sy-ipa-small"><span>Usual <Line line={p.usual} picked={picked} /></span><span>Sounded like <Line line={p.heard!} picked={picked} /></span></span>;
}
