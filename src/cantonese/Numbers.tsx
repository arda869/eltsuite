import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { afterNumber, KIND_WORDS, KINDS, levelIn, nearOnes, noteFor, numbersPlan, rangeWords, readAnswer, written, type NumberAsked, type NumberKept, type NumberKind } from '../../functions/cantonese/numbers.js';
import { UiIcon } from '../components/UiIcon';
import { db } from '../lib/firebase';
import { onPhone } from '../lib/useMedia';
import { numberWords, secondOf, sorry, type Settings } from './data';
import { useStudies, type Doing } from './log';
import { Choice, Marked, useBar } from './parts';
import { soundOf } from './rowSounds';
import { SlowMark } from './SayIt';
import { usePlayer, type Sound } from './sound';
import './cantonese.css';

// Numbers by ear: a price, a time, how many, a phone number or a bus, said as people say them (functions/cantonese/numbers.js),
// and typed in figures or chosen. The two voices take turns. It starts easy and grows with what goes well.

const place = (uid: string) => doc(db, 'cantonese', uid, 'study', 'numbers');
/** How far each kind of number has come. Undefined until we know. */
export function useNumbers(uid: string) {
  const [kept, setKept] = useState<NumberKept | undefined>();
  useEffect(() => onSnapshot(place(uid), (s) => setKept((s.data() as NumberKept | undefined) ?? {}), (e) => { console.error(e); setKept({}); }), [uid]);
  return kept;
}
const ASK: Record<NumberKind, string> = { price: 'How much is it?', time: 'What time is it?', count: 'How many?', phone: 'What’s the number?', bus: 'Which bus?' };
const HINT: Record<NumberKind, string> = { price: 'In dollars, such as 12 or 12.50', time: 'Such as 3:15 or 315', count: 'A half is .5', phone: 'The figures you hear', bus: 'With its letter, if it has one' };
const askOf = (q: NumberAsked) => (q.kind !== 'count' ? ASK[q.kind] : q.unit === 'hours' ? 'How many hours?' : q.unit === 'catties' ? 'How many catties?' : `How many ${q.unit}?`);
type How = 'type' | 'choose';
const HOW = 'cantonese-numbers', howNow = (): How => { try { return localStorage.getItem(HOW) === 'choose' ? 'choose' : 'type'; } catch { return 'type'; } };
type Answered = { q: NumberAsked; given: string; right: boolean };

export function Numbers({ uid, settings, onDone, onOver }: { uid: string; settings: Settings; onDone: () => void; onOver: () => void }) {
  const kept = useNumbers(uid);
  return kept ? <Run uid={uid} settings={settings} start={kept} onDone={onDone} onOver={onOver} /> : <p className="cy-quiet">One moment…</p>;
}
function Run({ uid, settings, start, onDone, onOver }: { uid: string; settings: Settings; start: NumberKept; onDone: () => void; onOver: () => void }) {
  const { log } = useStudies(), now = useRef(start), [kind, setKind] = useState<NumberKind | 'all'>('all'), [items, setItems] = useState(() => numbersPlan(start)), [done, setDone] = useState<Answered[]>([]), [at, setAt] = useState(0), [how, setHow] = useState(howNow), [bar, setBar] = useBar(), q = items[at], over = !q;
  const began = useRef(log.seconds), count = useRef(0), finish = useRef(() => {});
  finish.current = () => { if (!count.current) return; count.current = 0; log.begin(null, 'session', { seconds: log.seconds - began.current }).end(); };
  useEffect(() => () => finish.current(), []);
  useEffect(() => { if (over) { finish.current(); onOver(); } }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  const again = (k = kind) => { finish.current(); began.current = log.seconds; setItems(numbersPlan(now.current, k === 'all' ? KINDS : [k])); setDone([]); setAt(0); };
  const answer = (given: string) => {
    const right = given === q.answer;
    now.current = afterNumber(now.current, q, right); count.current++;
    // It waits on the device while there is no connection.
    void setDoc(place(uid), JSON.parse(JSON.stringify(now.current))).catch((e) => console.error(e));
    setDone([...done, { q, given, right }]);
  };
  const kinds = <div className="cy-filter cy-kinds" role="group" aria-label="What to listen to">{(['all', ...KINDS] as const).map((k) => <button key={k} type="button" className={'cy-tag' + (kind === k ? ' on' : '')} aria-pressed={kind === k} onClick={() => { setKind(k); again(k); }}>{k === 'all' ? 'A mix' : KIND_WORDS[k]}</button>)}</div>;
  if (over) return <div className="cy-run is-numbers"><Over done={done} kept={now.current} kinds={kinds} onDone={onDone} onMore={() => again()} /></div>;
  return (
    <div className="cy-run is-numbers">
      <div className="cy-runhead"><span className="cy-count"><b>{done.length}</b> of {items.length} done</span><span className="cy-runline" aria-hidden="true"><i style={{ width: `${(done.length / items.length) * 100}%` }} /></span></div>
      <div className="cy-scroll">{kinds}<div className="cy-card"><div className="fc cy-paper" key={q.text + at}>
        <One uid={uid} q={q} voice={at % 2 ? secondOf(settings) : settings.voice} second={at % 2 === 1} how={how} onHow={(h) => { setHow(h); try { localStorage.setItem(HOW, h); } catch { /* it starts with typing the next time */ } }} bar={bar} answered={done[at] ?? null} onAnswer={answer} onNext={() => setAt(at + 1)} />
      </div></div></div>
      <div className="cy-bar is-run" ref={setBar} />
    </div>
  );
}

function One({ uid, q, voice, second, how, onHow, bar, answered, onAnswer, onNext }: { uid: string; q: NumberAsked; voice?: string; second: boolean; how: How; onHow: (h: How) => void; bar: HTMLElement | null; answered: Answered | null; onAnswer: (given: string) => void; onNext: () => void }) {
  const { log } = useStudies(), player = usePlayer(), [sound, setSound] = useState<Sound | null>(null), [problem, setProblem] = useState(''), [slow, setSlow] = useState(false), [typed, setTyped] = useState(''), [says, setSays] = useState(''), line = useRef<Doing | null>(null), box = useRef<HTMLInputElement>(null), plays = useRef(0), choices = useMemo(() => [q.answer, ...nearOnes(q)].map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]), [q]);
  const words = { text: q.text, jyutping: q.shown, english: written(q) }, alive = useRef(true);
  const play = (s = sound) => { if (!s) return; if (player.playing) { player.stop(); return; } plays.current++; player.play([{ who: 'voice', sound: s, from: 0, to: s.secs }], { slow }); };
  const load = () => { setProblem(''); soundOf(uid, numberWords(q, second), voice).then((s) => { if (alive.current) { setSound(s); play(s); } }, (e) => { if (alive.current) setProblem(sorry(e, 'We couldn’t make the sound just now. Check your connection and try again.')); }); };
  useEffect(() => { alive.current = true; line.current = log.begin(null, 'number', { ...words, side: 'hear' }); load(); return () => { alive.current = false; if (line.current && !line.current.ended) line.current.drop(); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const give = (given: string) => {
    if (answered || !sound) return;
    line.current?.end({ result: given === q.answer ? 'right' : 'wrong', ...(plays.current > 1 ? { times: plays.current } : {}), number: { kind: q.kind, form: q.form, ...(given === q.answer ? {} : { given: written({ ...q, answer: given }) }) } });
    onAnswer(given);
  };
  const check = () => { const given = readAnswer(q.kind, typed); if (!given) { setSays(typed.trim() ? 'We can’t read that as a number. Check what you typed.' : 'Type what you hear first.'); box.current?.focus(); return; } give(given); };
  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (e) => { if (!answered || e.key !== 'Enter' || e.repeat || e.defaultPrevented || (e.target as HTMLElement).closest('button')) return; e.preventDefault(); onNext(); };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);
  return (
    <>
      <header className="cy-top"><p className="cy-ask">{askOf(q)}</p>{answered && <h1>{written(q)}</h1>}</header>
      {!answered && <button type="button" className={'cy-bigplay' + (player.playing ? ' on' : '')} disabled={!sound} aria-label={player.playing ? 'Stop' : 'Listen'} onClick={() => play()}><UiIcon name={player.playing ? 'pause' : 'play'} size={36} /></button>}
      {problem && <p className="cy-says is-off" role="alert">{problem} <button type="button" className="cy-try" onClick={load}>Try again</button></p>}
      {answered ? (
        <div className="cy-numsays" role="status">
          <p className="cy-itext"><Marked jyutping={q.jyutping} />{q.shown !== q.jyutping && <b>{q.shown.split(' ').at(-1)}</b>}<small lang="yue-Hant-HK">{q.text}</small></p>
          <p>{answered.right ? 'That’s it.' : `You ${how === 'type' ? 'typed' : 'chose'} ${written({ ...q, answer: answered.given })}.`}</p>
          {noteFor(q) && <p className="cy-note">{noteFor(q)}</p>}
        </div>
      ) : how === 'type' ? (
        <form className="cy-numtype" noValidate onSubmit={(e) => { e.preventDefault(); check(); }}>
          <label><span>{HINT[q.kind]}</span><input ref={box} value={typed} autoFocus={!onPhone()} autoComplete="off" autoCapitalize="characters" inputMode={q.kind === 'bus' ? 'text' : q.kind === 'phone' ? 'numeric' : 'decimal'} enterKeyHint="done" aria-invalid={!!says} onChange={(e) => { setTyped(e.target.value); setSays(''); }} /></label>
          <button type="submit" className="btn primary" disabled={!sound}>Check</button>
          {says && <p className="cy-says is-off" role="alert">{says}</p>}
        </form>
      ) : <div className="cy-options is-numbers" role="group" aria-label="Choose what you hear">{choices.map((c) => <button key={c} type="button" disabled={!sound} onClick={() => give(c)}>{written({ ...q, answer: c, unit: '' })}</button>)}</div>}
      {!answered && <Choice label="How to answer" className="cy-numhow" value={how} onChange={onHow} options={[{ v: 'type', label: 'Type it' }, { v: 'choose', label: 'Choose' }]} />}
      {bar && createPortal(<>{answered && <button type="button" className="btn primary cy-next" onClick={onNext}>Next</button>}<div className="cy-acts" role="group" aria-label="Listen"><button type="button" aria-pressed={slow} onClick={() => setSlow(!slow)}><SlowMark /><span>{slow ? 'Slow: on' : 'Slower'}</span></button><button type="button" disabled={!sound} onClick={() => play()}><UiIcon name={player.playing ? 'pause' : 'play'} size={24} /><span>{player.playing ? 'Stop' : 'Listen again'}</span></button></div></>, bar)}
    </>
  );
}

function Over({ done, kept, kinds, onDone, onMore }: { done: Answered[]; kept: NumberKept; kinds: React.ReactNode; onDone: () => void; onMore: () => void }) {
  const right = done.filter((d) => d.right).length, seen = KINDS.filter((k) => done.some((d) => d.q.kind === k));
  return (
    <div className="cy-over">
      <h1>Done for now</h1>
      <p>You followed {right === done.length ? `all ${done.length}` : `${right} of ${done.length}`}.</p>
      <div className="cy-overdo"><button type="button" className="btn primary" onClick={onDone}>Back to your phrases</button><button type="button" className="btn" onClick={onMore}>Practise more</button></div>
      {kinds}
      <ul className="cy-overlist">{[...done].sort((a, b) => Number(a.right) - Number(b.right)).map((d, i) => <li key={i}><Marked jyutping={d.q.jyutping} /><span>{written(d.q)}</span><span className="cy-overlevel"><small>{d.right ? 'Right' : `You answered ${written({ ...d.q, answer: d.given, unit: '' })}`}</small></span></li>)}</ul>
      <p className="cy-note">Next: {seen.map((k) => `${KIND_WORDS[k].toLowerCase()} ${rangeWords(k, levelIn(kept, k))}`).join('; ')}.</p>
    </div>
  );
}
