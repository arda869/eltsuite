import { useEffect, useRef, useState } from 'react';
import { useEditorClass } from '../editor/context';
import { makeSpoken } from '../lib/makeSpoken';
import { keepLines, unrecorded } from '../lib/spokenLines';
import type { ActivitySettings } from './model';

/** The computer players' voices, in the right-hand pane: how many sentences are recorded, and making the ones that aren't. */
export function MakeVoices({ sounds, texts, count, ready, onSounds }: { sounds: ActivitySettings['sounds']; texts: string[]; count: number; ready: boolean; onSounds: (sounds: ActivitySettings['sounds']) => void }) {
  const { classId } = useEditorClass(), missing = unrecorded(sounds, texts, count).length, whole = texts.length * count, players = count > 1 ? 'computer players speak' : 'computer player speaks';
  const [busy, setBusy] = useState(false), [left, setLeft] = useState(0), [note, setNote] = useState(''), stop = useRef(false), latest = useRef(onSounds);
  latest.current = onSounds;
  useEffect(() => { stop.current = false; return () => { stop.current = true; }; }, []);
  const make = async () => {
    setBusy(true); setNote(''); setLeft(missing); stop.current = false;
    try { await makeSpoken({ space: classId, texts, voices: count, have: sounds, stopped: () => stop.current, onMade: (made, more) => { latest.current(keepLines(made, texts, count)); setLeft(more); } }); setNote(''); }
    catch (e) { setNote(`${(e as Error).message || 'We couldn’t make the voices just now.'} What’s made so far is kept.`); }
    finally { setBusy(false); }
  };
  return <div className="gf-voices">
    <p>{!missing ? `The ${players} with ${count > 1 ? 'recorded voices' : 'a recorded voice'}. ${whole} sentences are ready.` : missing < whole ? `${missing} of ${whole} sentences need a recording.` : `Make ${count > 1 ? 'natural voices for the computer players' : 'a natural voice for the computer player'}. Until then each device uses its own voice.`}</p>
    {missing > 0 && (busy ? <p role="status">Making the voices… {left} to go. <button type="button" className="btn small-btn" onClick={() => { stop.current = true; }}>Stop</button></p>
      : <button type="button" className="btn small-btn" disabled={!classId || !ready} onClick={() => void make()}>{missing < whole ? 'Make the missing voices' : 'Make the voices'}</button>)}
    {!classId && missing > 0 && <small>Save the lesson in a class first.</small>}
    {note && <p className="error small" role="alert">{note}</p>}
  </div>;
}
