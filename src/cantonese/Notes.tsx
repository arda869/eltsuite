import { useEffect, useMemo, useRef, useState } from 'react';
import { bareText, hasHan, isHan, pairUp, syllablesOf } from '../../functions/cantonese/jyutping.js';
import type { NotePiece } from '../../functions/cantonese/usual.js';
import { UiIcon } from '../components/UiIcon';
import { change, sorry, type Phrase } from './data';
import { soundOf } from './rowSounds';
import { NOT_PLAYED, usePlayer } from './sound';

// Notes about a phrase: the AI's, which says so, and the owner's own. Any Cantonese in them has its Jyutping and can be heard.

/** How characters are read takes some room, so it is fetched when a note needs it. */
let usual: typeof import('../../functions/cantonese/usual.js') | null = null;
export const usualWords = async () => (usual ??= await import('../../functions/cantonese/usual.js'));
function useUsual(on: boolean) {
  const [ready, setReady] = useState(!!usual);
  useEffect(() => { if (on && !ready) usualWords().then(() => setReady(true)).catch((e) => console.error(e)); }, [on, ready]);
  return ready ? usual : null;
}
/** How words are read in the phrases that are here already. */
const readIn = (phrases: Phrase[]) => (words: string) => {
  const want = bareText(words);
  for (const p of phrases) { if (!p.text.includes(want) || !pairUp(p.text, p.jyutping).fits) continue; const han = [...p.text].filter(isHan).join(''), at = han.indexOf(want); if (at >= 0) return syllablesOf(p.jyutping).slice(at, at + [...want].length).join(' '); }
  return '';
};

let quiet: (() => void) | null = null;
/** A few words beside a phrase, with their Jyutping, to hear. */
export function Heard({ uid, p, text, jyutping, voice }: { uid: string; p: Phrase; text: string; jyutping: string; voice?: string }) {
  const player = usePlayer(), [waiting, setWaiting] = useState(false), [problem, setProblem] = useState(''), asked = useRef(0), on = waiting || !!player.playing;
  const press = async () => {
    const mine = ++asked.current;
    if (on) { player.stop(); setWaiting(false); return; }
    quiet?.(); quiet = () => { asked.current++; player.stop(); setWaiting(false); };
    setProblem(''); setWaiting(true);
    try { const sound = await soundOf(uid, { ...p, text, jyutping, other: true }, voice); if (asked.current !== mine) return; player.play([{ who: 'voice', sound, from: 0, to: sound.secs }]); }
    catch (e) { if (asked.current === mine) setProblem(sorry(e, 'We couldn’t play that just now. Check your connection and try again.')); }
    if (asked.current === mine) setWaiting(false);
  };
  return <><button type="button" className={'cy-heard' + (on ? ' on' : '')} aria-label={`${on ? 'Stop' : 'Play'} ${jyutping}`} onClick={() => void press()}><UiIcon name={on ? 'pause' : 'play'} size={16} /><b lang="yue-Hant-HK">{text}</b><span>{jyutping}</span></button>{(problem || player.failed) && <span role="alert">{problem || NOT_PLAYED}</span>}</>;
}
export function NoteText({ uid, p, note, phrases, voice }: { uid: string; p: Phrase; note: string; phrases: Phrase[]; voice?: string }) {
  const m = useUsual(hasHan(note)), pieces = useMemo((): NotePiece[] => (m ? m.notePieces(note, readIn(phrases)) : [{ text: note }]), [m, note, phrases]);
  return <>{pieces.map((x, i) => (x.jyutping ? <Heard key={i} uid={uid} p={p} text={x.text} jyutping={x.jyutping} voice={voice} /> : x.jyutping === '' ? <span key={i} lang="yue-Hant-HK" title="Write its Jyutping after it, in brackets, to hear it.">{x.text}</span> : <span key={i}>{x.text}</span>))}</>;
}

/** The two notes, each changed where it stands. */
export function Notes(props: { uid: string; p: Phrase; phrases: Phrase[]; voice?: string }) {
  const { uid, p } = props;
  return (
    <div className="cy-notes">
      <OneNote {...props} label={p.own.note ? 'How it is used' : 'How it is used, from AI'} note={p.note} onSave={(note) => change(uid, p.id, { note, own: { ...p.own, note: 'hand' } })} />
      <OneNote {...props} label="My note" note={p.mine ?? ''} add="Add a note of your own" onSave={(mine) => change(uid, p.id, { mine })} />
    </div>
  );
}
function OneNote({ uid, p, phrases, voice, label, note, add, onSave }: { uid: string; p: Phrase; phrases: Phrase[]; voice?: string; label: string; note: string; /** What the button says while there is no note. */ add?: string; onSave: (note: string) => Promise<void> }) {
  const [typed, setTyped] = useState<string | null>(null), [problem, setProblem] = useState('');
  useEffect(() => setTyped(null), [p.id]);
  if (typed === null) return note
    ? <div className="cy-onenote"><span>{label}</span><p><NoteText uid={uid} p={p} note={note} phrases={phrases} voice={voice} /></p><button type="button" className="cy-link" aria-label={`Edit “${label}”`} onClick={() => setTyped(note)}><UiIcon name="edit" size={18} /></button></div>
    : add ? <button type="button" className="cy-link cy-addnote" onClick={() => setTyped('')}><UiIcon name="plus" size={18} />{add}</button> : null;
  const save = async () => { try { await onSave(typed.replace(/\s+/g, ' ').trim().slice(0, 400)); setTyped(null); } catch (e) { console.error(e); setProblem('We couldn’t save that just now. Check your connection and try again. Your note is still here.'); } };
  return (
    <form className="cy-noteedit" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <label><span>{label}</span><textarea rows={3} autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={add && 'Where you heard it, or who says it'} /></label>
      <p className="cy-note">To hear Cantonese in a note, write its Jyutping after it: 多謝 (do1 ze6).</p>
      {problem && <p className="cy-says is-off" role="alert">{problem}</p>}
      <div><button type="submit" className="btn primary">Save</button><button type="button" className="btn" onClick={() => setTyped(null)}>Cancel</button></div>
    </form>
  );
}
