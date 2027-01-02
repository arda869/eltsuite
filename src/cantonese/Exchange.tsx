import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { bareText, meaningsOf, syllablesOf } from '../../functions/cantonese/jyutping.js';
import type { Did } from '../../functions/cantonese/levels.js';
import { UiIcon } from '../components/UiIcon';
import { addPhrases, replyWords, secondOf, sorry, type Book, type Hard, type Phrase, type Reply, type Settings, type Words } from './data';
import { useStudies, type Doing } from './log';
import { Marked } from './parts';
import { otherAnswers } from './plan';
import { backOf } from './Replies';
import { soundOf } from './rowSounds';
import { SlowMark, Summary, useKeptSaying } from './SayIt';
import { partTurns } from './say';
import { usePlayer, type Player, type Sound } from './sound';

// A short exchange: the owner says a phrase, or hears it; somebody else answers; what that means is chosen, by ear alone; and
// then something is said back, or it ends there. Following the answer is about hearing, the recordings are about saying.

/** The sound of some words, asked for once. */
function useWords(uid: string, words: Words | null, voice: string | undefined) {
  const [got, setGot] = useState<{ key: string; sound: Sound | null; problem: string } | null>(null), key = words ? `${words.id}|${words.text}|${words.jyutping}` : '', at = useRef({ words, voice }); at.current = { words, voice };
  const load = () => { const { words, voice } = at.current; if (!words) return; setGot({ key, sound: null, problem: '' }); soundOf(uid, words, voice).then((sound) => setGot({ key, sound, problem: '' }), (e) => setGot({ key, sound: null, problem: sorry(e, 'We couldn’t make the sound just now. Check your connection and try again.') })); };
  useEffect(load, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = got?.key === key ? got : null;
  return { sound: mine?.sound ?? null, problem: mine?.problem ?? '', again: load };
}
const whole = (sound: Sound) => [{ who: 'voice' as const, sound, from: 0, to: sound.secs }];

type Props = { uid: string; p: Phrase; r: Reply; book: Book; bar: HTMLElement | null; /** The meaning that was chosen. */ answered: string | null; onAnswer: (meaning: string, right: boolean) => void; onNext: () => void; onHard: (hard: Hard[]) => void };
export function Exchange({ uid, p, r, book, bar, answered, onAnswer, onNext, onHard }: Props) {
  const { settings, phrases } = book, player = usePlayer(), [slow, setSlow] = useState(false), [step, setStep] = useState<'say' | 'hear'>('say'), right = meaningsOf(r.english).first;
  const theirs = useWords(uid, replyWords(p, r), secondOf(settings)), back = useMemo(() => backOf(r, phrases), [r.id, answered !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  const choices = useMemo(() => [right, ...otherAnswers(p, r, phrases)].map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]), [p.id, r.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // They answer by themselves, a moment after the phrase was said.
  const began = useRef(false), end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (step !== 'hear' || !theirs.sound || began.current) return; began.current = true; const t = window.setTimeout(() => player.play(whole(theirs.sound!), { slow }), 500); return () => window.clearTimeout(t); }, [step, theirs.sound]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (answered !== null) end.current?.scrollIntoView({ block: 'end' }); }, [answered]);
  const turn: TurnProps = { uid, settings, player, slow, onSlow: () => setSlow(!slow), bar, onHard, reply: r.id };
  const next = <button type="button" className="btn primary cy-next" onClick={onNext}>Next</button>;
  return (
    <section className="cy-talk" aria-label="A short exchange">
      <MyTurn {...turn} words={p} label={step === 'say' ? 'Say this, or listen to it' : 'You'} did="said" now={step === 'say'} told={answered !== null} onDone={() => setStep('hear')} />
      {step === 'hear' && <div className="cy-turn is-them">
        <p className="cy-turnwho">{answered === null ? 'They answer' : 'They say'}</p>
        {answered === null ? (theirs.problem ? <p role="alert">{theirs.problem} <button type="button" className="cy-try" onClick={theirs.again}>Try again</button></p> : <p className="cy-turnwait">{theirs.sound ? 'What do they mean?' : 'Making the voice…'}</p>)
          : <div role="status"><Lines text={r.text} jyutping={r.jyutping} english={r.english} />{r.when && <p className="cy-note">{r.when}</p>}<p className="cy-note">{answered === right ? 'That’s what you chose.' : <>You chose “{answered}”.</>}</p></div>}
      </div>}
      {step === 'hear' && answered === null && <div className="cy-options" role="group" aria-label="Choose what they mean">{choices.map((c) => <button key={c} type="button" disabled={!theirs.sound} onClick={() => { player.stop(); onAnswer(c, c === right); }}>{c}</button>)}</div>}
      {answered !== null && (back ? <>
        <MyTurn {...turn} key="back" words={back.own ?? { ...p, text: back.text, jyutping: back.jyutping, english: back.english, other: true }} label="Say something back" did="said-back" now told hidden foot={next}
          more={!back.own && <AddIt uid={uid} text={back.text} phrases={phrases} tags={p.tags} learn={settings.learn ?? false} />} />
      </> : <p className="cy-turnend">It can end there.</p>)}
      <div ref={end} />
      {bar && step === 'hear' && (answered === null || !back) && createPortal(<>{answered !== null && next}<div className="cy-acts" role="group" aria-label="Listen"><button type="button" aria-pressed={slow} onClick={() => setSlow(!slow)}><SlowMark /><span>{slow ? 'Slow: on' : 'Slower'}</span></button><button type="button" disabled={!theirs.sound} aria-label={player.playing ? 'Stop' : 'Listen again'} onClick={() => (player.playing ? player.stop() : player.play(whole(theirs.sound!), { slow }))}><UiIcon name={player.playing ? 'pause' : 'play'} size={24} /><span>{player.playing ? 'Stop' : 'Listen again'}</span></button></div></>, bar)}
      {player.failed && <p className="cy-says is-off" role="alert">The sound didn’t play. Press Listen again.</p>}
    </section>
  );
}
const Lines = ({ text, jyutping, english, learn = false }: { text: string; jyutping: string; english: string; learn?: boolean }) => <><p className="cy-itext"><Marked jyutping={jyutping} text={learn ? text : undefined} />{learn ? <small>{jyutping}</small> : <small lang="yue-Hant-HK">{text}</small>}</p><p>{meaningsOf(english).first}</p></>;

type TurnProps = { uid: string; settings: Settings; player: Player; slow: boolean; onSlow: () => void; bar: HTMLElement | null; onHard: (hard: Hard[]) => void; reply: string };
/** What the owner says: its meaning, the words when they are shown, and what came of the recording, in the same words as everywhere. */
function MyTurn({ uid, settings, player, slow, onSlow, bar, onHard, reply, words, label, did, now, told, hidden = false, foot, more, onDone }: TurnProps & { words: Words; label: string; did: Did; /** It is the owner's turn. */ now: boolean; /** What came of the recording may be said. */ told: boolean; /** The words are hidden at first. */ hidden?: boolean; foot?: ReactNode; more?: ReactNode; onDone?: () => void }) {
  const { log } = useStudies(), { sound, problem, again } = useWords(uid, words, settings.voice), [shown, setShown] = useState(!hidden), line = useRef<Doing | null>(null), heard = useRef(false), syllables = syllablesOf(words.jyutping);
  const saying = useKeptSaying(uid, words, settings, sound, () => line.current ?? undefined, { onSaid: (s) => onHard(s.hard) }), { said, state } = saying, recording = state === 'on' || state === 'asking', busy = state === 'working';
  useEffect(() => { if (saying.error) line.current?.drop(); }, [saying.error]);
  // Left in the middle of a recording: that is no line in the log. One that is being checked is finished by its answer.
  const stops = useRef(recording); stops.current = recording;
  useEffect(() => () => { if (stops.current) line.current?.drop(); }, []);
  // Said, or heard to the end: then it is their turn.
  useEffect(() => { if (said) { setShown(true); onDone?.(); } }, [said?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (player.playing) return; if (heard.current) { heard.current = false; onDone?.(); } }, [player.playing]); // eslint-disable-line react-hooks/exhaustive-deps
  const listen = () => { if (player.playing) { player.stop(); return; } if (!sound) return; heard.current = true; player.play(whole(sound), { slow }); };
  const say = () => { if (recording) saying.stop(); else { heard.current = false; player.stop(); if (line.current && !line.current.ended) line.current.drop(); line.current = log.begin(words, did, { side: 'say', ...(words.other ? { reply } : {}) }, { wait: true }); saying.start(); } };
  return (
    <div className={'cy-turn is-me' + (now ? ' is-now' : '')}>
      <p className="cy-turnwho">{label}</p>
      {shown ? <Lines text={words.text} jyutping={words.jyutping} english={words.english} learn={!words.other && words.learn} /> : <p>{meaningsOf(words.english).first}</p>}
      {recording || busy ? <p className="cy-note" role="status">{busy ? 'One moment…' : state === 'asking' ? 'Waiting for your microphone…' : 'Say it now. Press Stop when you finish.'}</p>
        : said && told ? <Summary said={said} syllables={syllables} picked={null} onPick={(i) => i !== null && player.play(partTurns(sound, said, i))} /> : null}
      {said && told && !said.checking && said.problem && <p className="cy-note">{said.problem}</p>}
      {problem && <p role="alert">{problem} <button type="button" className="cy-try" onClick={again}>Try again</button></p>}
      {saying.error && <p role="alert">{saying.error}</p>}
      {shown && more}
      {now && bar && createPortal(<>{foot}<div className="cy-acts" role="group" aria-label="Listen and say it">
        {shown ? <>
          <button type="button" aria-pressed={slow} onClick={onSlow}><SlowMark /><span>{slow ? 'Slow: on' : 'Slower'}</span></button>
          <button type="button" disabled={!sound || recording || busy} onClick={listen}><UiIcon name={player.playing ? 'pause' : 'play'} size={24} /><span>{player.playing ? 'Stop' : 'Listen'}</span></button>
          {said && foot && <button type="button" disabled={recording || busy} aria-label="Listen to you" onClick={() => player.play([{ who: 'me', sound: said.sound, from: Math.max(0, said.melody.mine.spans[0].start - 0.15), to: said.sound.secs }])}><UiIcon name="person" size={24} /><span>You</span></button>}
        </> : <button type="button" className="cy-show" disabled={recording} onClick={() => setShown(true)}><UiIcon name="eye" size={24} /><span>Show</span></button>}
        <button type="button" className={'cy-mic' + (recording ? ' on' : '')} disabled={!saying.can || busy || state === 'asking'} onClick={say}><UiIcon name={recording ? 'videoStop' : 'mic'} size={24} /><span>{recording ? 'Stop' : said && !busy ? 'Say it again' : 'Say it'}</span></button>
      </div></>, bar)}
    </div>
  );
}
/** A short turn that isn't one of the owner's phrases yet can become one. */
function AddIt({ uid, text, phrases, tags, learn }: { uid: string; text: string; phrases: Phrase[]; tags: string[]; learn: boolean }) {
  const has = phrases.some((x) => bareText(x.text) === bareText(text)), [problem, setProblem] = useState('');
  if (has) return <p className="cy-note" role="status">It’s in your phrases now.</p>;
  return <><button type="button" className="cy-link" onClick={() => { setProblem(''); addPhrases(uid, [text], { tags, learn }).catch((e) => { console.error(e); setProblem('We couldn’t save that just now. Check your connection and try again.'); }); }}><UiIcon name="plus" size={18} />Add it to your phrases</button>{problem && <p role="alert">{problem}</p>}</>;
}
