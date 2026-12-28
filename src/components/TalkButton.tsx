import { useEffect, useRef, useState } from 'react';
import { canHear, hearsOnDevice, listen, type Heard } from '../lib/hear';
import './talk.css';

const MIC = <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>;
type Instead = 'tap' | 'type';
const why = (kind: Exclude<Heard['kind'], 'said'>, instead: Instead) => ({
  nothing: `We didn’t hear any words. Try again, or ${instead}.`,
  refused: `The microphone is off for this page. You can ${instead} instead.`,
  noMic: `We can’t find a microphone. You can ${instead} instead.`,
  cannot: `Your browser can’t listen right now. You can ${instead} instead.`,
}[kind]);
// Told once in a visit, not kept anywhere.
let told = false;

/**
 * A learner speaks instead of tapping cards. Tap to start; it stops by itself at the end of the sentence, or at a
 * second tap (phones only allow the microphone after a whole tap, so there is no holding down). The words show as
 * they are heard. The first time, where the browser may send the sound to its
 * maker, it says so and waits for a yes. Give the learner another way to do the same thing beside it: with no
 * microphone, no permission or no such browser, that is how they play.
 */
export function TalkButton({ onHeard, onStart, onCannot, disabled = false, label = 'Tap to speak', instead = 'tap' }: { onHeard: (said: string[]) => void; onStart?: () => void; disabled?: boolean; label?: string;
  /** The other way to do it, as the notes name it. */ instead?: Instead; /** Listening isn't possible here: open the other way. */ onCannot?: () => void }) {
  const [on, setOn] = useState(false), [words, setWords] = useState(''), [note, setNote] = useState(''), [asking, setAsking] = useState(false);
  const ear = useRef<ReturnType<typeof listen> | null>(null), heard = useRef(onHeard);
  useEffect(() => { heard.current = onHeard; });
  // The browser is asked nothing about listening until the first tap: a few versions close the page when they are asked.
  useEffect(() => () => ear.current?.cancel(), []);
  useEffect(() => { if (disabled) ear.current?.cancel(); }, [disabled]);
  if (!canHear()) return <p className="talk-note" role="note">This browser can’t listen to you. Say the words, then {instead}{instead === 'type' ? ' them' : ''}.</p>;

  const start = () => {
    if (disabled || ear.current) return;
    onStart?.(); setWords(''); setNote(''); setAsking(false); setOn(true);
    const mine = listen({ onWords: setWords }); ear.current = mine;
    void mine.result.then(h => {
      if (ear.current === mine) ear.current = null;
      setOn(false);
      if (h.kind === 'said') { setWords(h.said[0]); heard.current(h.said); } else { setWords(''); setNote(why(h.kind, instead)); if (h.kind !== 'nothing') onCannot?.(); }
    });
  };
  const press = async () => { if (told || await hearsOnDevice()) start(); else setAsking(true); };
  const click = () => { if (on) ear.current?.stop(); else void press(); };
  if (asking) return <div className="talk talk-ask" role="group" aria-label="Before you speak">
    <p>Your browser listens and writes your words. It may send your voice to the company that makes the browser. We don’t keep your voice.</p>
    <span><button type="button" className="btn small-btn primary" onClick={() => { told = true; start(); }}>Start speaking</button><button type="button" className="btn small-btn" onClick={() => { setAsking(false); onCannot?.(); }}>{instead === 'type' ? 'Type instead' : 'Tap instead'}</button></span>
  </div>;
  return <div className={`talk${on ? ' on' : ''}`}>
    <button type="button" className="talk-btn" aria-pressed={on} disabled={disabled} onClick={click}><i className="talk-mic">{MIC}</i>{on ? 'Listening…' : label}</button>
    <p className="talk-words" role="status">{on ? words || 'Speak now' : note || (words ? `“${words}”` : '')}</p>
  </div>;
}
