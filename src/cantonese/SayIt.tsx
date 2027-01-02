import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { levelOf, sayLevel, type Did } from '../../functions/cantonese/levels.js';
import { meaningsOf, syllablesOf } from '../../functions/cantonese/jyutping.js';
import { UiIcon } from '../components/UiIcon';
import { Choice } from './parts';
import { change, keepPartTake, keepTake, setSettings, sorry, speak, useSoundDoc, useTakes, type Hard, type Phrase, type Settings, type TakeDoc, type Words } from './data';
import { useStudies, type Doing } from './log';
import { partVoice, partWords, placed } from './partTry';
import { foundIn, hardIn, partTurns, saidFrom, unsureIn, useSaying, verdictOf, type Said } from './say';
import { Jyut, SoundPicture } from './SoundPicture';
import { saidWell } from './spacing';
import { TimingPicture } from './TimingPicture';
import { widened, type Part } from './piece';
import { usePlayer, voiceFrom, type Sound, type Turn, type Who } from './sound';
import type { OnPart } from './usePieces';
import { nextStep, soundWords, toneWords, whichOne } from './words';

// Listening to a phrase and saying it: the sound picture with its buttons. The phrase's page and practice both use it.

/** The phrase's sound in the chosen voice. It is asked for when it isn't there yet, and once more when the owner asks. */
export function useVoice(uid: string, p: Phrase | undefined, voiceId: string | undefined) {
  const doc = useSoundDoc(uid, p, voiceId), [problem, setProblem] = useState(''), asked = useRef(''), ready = !!p?.text && !!p.jyutping && p.state !== 'waiting', key = p ? `${p.id}|${voiceId ?? ''}|${p.text}|${p.jyutping}` : '';
  const ask = () => { if (!p) return; asked.current = key; setProblem(''); void speak({ phrase: p.id, ...(voiceId ? { voice: voiceId } : {}) }).catch((e) => setProblem(sorry(e, 'We couldn’t make the sound just now. Check your connection and try again.'))); };
  useEffect(() => { if (doc === null && ready && asked.current !== key) ask(); });
  const sound = useMemo(() => { if (!doc || !p) return null; try { return voiceFrom(`${p.id}|${doc.voice}|${doc.text}|${doc.jyutping}|${doc.made}|${doc.timed ?? ''}`, doc.audio, syllablesOf(doc.jyutping), doc.spans, doc.joined); } catch (e) { console.error(e); return null; } }, [doc, p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return { sound, problem, waiting: !sound && !problem, again: ask, /** Which voice it is, and when it was listened to for its syllables. */ voice: doc?.voice, timed: doc?.timed };
}

export const SlowMark = () => <svg className="ui-icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M4.5 17.500a8.500 8.500 0 1 1 15 0M12 15.500 8 10.500" /><circle cx="12" cy="15.500" r="1.500" /></svg>;
/** What to try next, above the picture so that it is seen at once: one thing at a time. Its syllable plays the voice's, then the
 *  owner's own. A syllable pressed in the picture says what was different in the line's place, so the picture stays where it is. */
export function Summary({ said, syllables, picked, onPick }: { said: Said; syllables: string[]; picked: number | null; onPick: (i: number | null) => void }) {
  if (said.checking) return <div className="cy-says cy-sum" role="status"><p>Listening to what you said…</p></div>;
  const all = syllables.map((_, i) => verdictOf(said, i)), next = nextStep(syllables, all, said.melody.stops), v = picked === null ? null : all[picked], i = next.i;
  if (v && picked !== null) return (
    <div className="cy-says cy-sum" role="status">
      <p className="cy-one"><Jyut syllable={syllables[picked]} v={v} /><span>{v.missing ? 'We didn’t hear this one.' : [v.sound.kind === 'off' ? soundWords(syllables[picked], v.sound) : v.sound.kind === 'clear' ? (v.sound.also ? 'The sounds came through. People say it this way too.' : 'The sounds came through.') : 'We’re not sure about the sounds.', v.tone.kind === 'off' ? toneWords(said.melody.tones[picked].tone, v.tone) : v.tone.kind === 'clear' ? (v.sound.kind === 'clear' ? 'So did the tone.' : 'The tone came through.') : 'We’re not sure about the tone.'].join(' ')}</span>{i !== picked && <button type="button" className="cy-link" onClick={() => onPick(null)}>Back</button>}</p>
    </div>
  );
  return (
    <div className="cy-says cy-sum" role="status">
      <p>{next.before}{i !== undefined && <button type="button" className="cy-try" aria-label={`Hear ${whichOne(syllables, i)} again, then your own`} onClick={() => onPick(i)}>{whichOne(syllables, i)}</button>}{next.after}</p>
      {next.advice && <p className="cy-advice">{next.advice}</p>}
    </div>
  );
}
/** Choosing a part is said until it was done once. */
const PARTS = 'cantonese-parts', usedParts = () => { try { return !!localStorage.getItem(PARTS); } catch { return false; } };
/** That it is no mark is said the first few times, and then it is known. */
const TOLD = 'cantonese-told', told = () => { try { return Number(localStorage.getItem(TOLD)) || 0; } catch { return 0; } };

/** missed: something in it was off. */
export type SaidNow = { clear: boolean; missed: boolean; hard: Hard[] };
type Props = {
  uid: string; p: Phrase; settings: Settings; learn?: boolean; /** Play the voice as soon as it is there. */ auto?: boolean;
  /** The front of a card: 'say' shows nothing of the phrase. Nor does 'hear', which has the sound to play and no picture, tones or length to guess from. onShow turns it. */ front?: 'say' | 'hear' | null; onShow?: () => void;
  /** Inside practice: what is pressed there comes first in the bar, and listening is a part of that exercise, not a line of its own. */ foot?: ReactNode; practising?: boolean; /** Where the buttons go: a bar of their own, which stays where it is. */ bar: HTMLElement | null;
  onSaid?: (s: SaidNow) => void;
};
/** A recording, and what is kept of it: the sound, how it went, the day it was said well, and the speaker's own range. Words that are
 *  no phrase of their own keep only their line in the log. */
export function useKeptSaying(uid: string, p: Words, settings: Settings, sound: Sound | null, line: () => Doing | undefined, { onTake, onSaid }: { onTake?: (t: TakeDoc) => void; onSaid?: (s: SaidNow) => void }) {
  const studies = useStudies(), now = useRef(studies); now.current = studies;
  return useSaying(p, sound, settings.range, (s, take) => {
    const hard = hardIn(s), checked = s.heard !== null, parts = hard.filter((h) => h.what !== 'stop'), clear = checked && !parts.length, result = !checked && !parts.length ? 'recorded' : parts.length ? 'some parts unclear' : 'clear';
    const of = (w: string) => hard.filter((h) => h.what === w);
    if (!p.other) {
      void keepTake(uid, p, take).catch((e) => console.error(e)); onTake?.(take);
      void change(uid, p.id, { tries: [{ at: s.at, clear, tones: of('tone').map((h) => ({ i: h.i, syllable: h.syllable, tone: h.tone!, as: h.as as number | undefined, sign: h.sign })), sounds: of('sound').map((h) => ({ i: h.i, syllable: h.syllable, as: h.as as string | undefined, part: h.part, ...(h.missing ? { missing: true } : {}) })), missed: of('missing').map((h) => h.i), stops: of('stop').map((h) => h.i) }, ...(p.tries ?? [])].slice(0, 5) }).catch((e) => console.error(e));
      if (clear) now.current.say.putBack(p.id, saidWell(now.current.say.progress[p.id]));
    }
    line()?.end({ result, hard, unsure: unsureIn(s), side: 'say', ...(p.other ? {} : { level: sayLevel(now.current.say.progress[p.id]) }) });
    // The speaker's own range, slowly, from every recording.
    const r = s.melody.range, was = settings.range;
    if (r) void setSettings(uid, { range: was ? { mid: was.mid * 0.8 + r.mid * 0.2, wide: was.wide * 0.8 + r.wide * 0.2 } : r }).catch(() => {});
    onSaid?.({ clear, missed: parts.length > 0, hard });
  });
}
/** Listen, say it, and see one over the other. */
export function SayIt({ uid, p, settings, learn = p.learn, auto, front = null, onShow, foot, practising = false, bar, onSaid }: Props) {
  const { sound, problem, waiting, again, voice: voiceId, timed } = useVoice(uid, p, settings.voice), voiceKey = `${p.id}|${voiceId ?? ''}|${p.jyutping}`, player = usePlayer(), [slow, setSlow] = useState(false), [view, setView] = useState<'lined' | 'time'>('lined'), [part, setPart] = useState<Part | null>(null), picked = part && part[0] === part[1] ? part[0] : null, [repeat, setRepeat] = useState(false), [takes, setTakes] = useTakes(uid, p.id), [old, setOld] = useState(false), [fresh] = useState(() => told() < 3), sum = useRef<HTMLDivElement>(null);
  const studies = useStudies(), { log } = studies, [one, setOne] = useState(false), lines = useRef<Partial<Record<Did, Doing>>>({}), syllables = useMemo(() => syllablesOf(p.jyutping), [p.jyutping]);
  /** A line for each kind of thing done here: done again, it is counted in the same one. */
  const mark = (did: Did, wait = false) => { const was = lines.current[did]; if (was && !was.ended && !wait) was.again(); else lines.current[did] = log.begin(p, did, {}, { wait }); return lines.current[did]!; };
  /** How well that is known, for the line: listening is about hearing it, a recording about saying it. */
  const level = (did: Did) => (did === 'said-part' ? {} : did === 'said' || did === 'listened-back' ? { level: sayLevel(studiesNow.current.say.progress[p.id]), side: 'say' as const } : { level: levelOf(studiesNow.current.hear.progress[p.id]), side: 'hear' as const }), studiesNow = useRef(studies); studiesNow.current = studies;
  useEffect(() => () => { for (const [did, d] of Object.entries(lines.current)) if (!d.ended) d.end(level(did as Did)); lines.current = {}; }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const saying = useKeptSaying(uid, p, settings, sound, () => lines.current.said, {
    onTake: (take) => setTakes((t) => ({ part: null, ...t, first: t?.first ?? take, last: take })),
    onSaid: (s) => { try { localStorage.setItem(TOLD, String(told() + 1)); } catch { /* it is said once more */ } onSaid?.(s); },
  });
  // A try at a part: its own words, its own piece of the voice and its own record. It changes nothing that is known of the phrase.
  const [trying, setTrying] = useState<Part | null>(null), [shows, setShows] = useState<'whole' | 'part'>('whole'), little = useMemo(() => (trying && sound ? { words: partWords(p, trying), voice: partVoice(sound, syllables, trying) } : null), [trying?.[0], trying?.[1], sound, p.text, p.jyutping]); // eslint-disable-line react-hooks/exhaustive-deps
  const bit = useSaying(little?.words ?? { ...p, other: true }, little?.voice ?? null, settings.range, (s, take) => {
    const hard = hardIn(s), off = hard.some((h) => h.what !== 'stop'), kept = { ...take, part: trying! };
    setTakes((t) => ({ first: null, last: null, ...t, part: kept })); void keepPartTake(uid, kept).catch((e) => console.error(e));
    lines.current['said-part']?.end({ result: off ? 'some parts unclear' : s.heard ? 'clear' : 'recorded', hard, unsure: unsureIn(s), side: 'say' });
  });
  const fullSaid = saying.said, partSaid = useMemo(() => (bit.said && trying ? placed(bit.said, trying, syllables) : null), [bit.said, trying, syllables]);
  const inParts = !!partSaid && (shows === 'part' || !fullSaid), said = inParts ? partSaid : fullSaid, { setSaid } = saying, sayingPart = bit.state !== 'idle', state = sayingPart ? bit.state : saying.state, recording = state === 'on' || state === 'asking', busy = state === 'working', error = saying.error || bit.error;
  useEffect(() => { if (busy) onShow?.(); }, [busy]); // eslint-disable-line react-hooks/exhaustive-deps
  // A recording that couldn't be used is no line in the log.
  useEffect(() => { if (saying.error) lines.current.said?.drop(); }, [saying.error]);
  useEffect(() => { if (bit.error) { lines.current['said-part']?.drop(); setShows('whole'); } }, [bit.error]);
  // So is the last try at a part, beside it.
  useEffect(() => {
    const t = takes?.part;
    if (practising || !sound?.known || !t?.part || bit.said || bit.state !== 'idle') return;
    const w = partWords(p, t.part), v = partVoice(sound, syllables, t.part), s = w && v && t.jyutping === w.jyutping ? saidFrom(t, w, v, settings.range) : null;
    if (s) { setTrying(t.part); bit.setSaid(s); if (!takes?.last) setOld(true); }
  }, [sound, takes]); // eslint-disable-line react-hooks/exhaustive-deps
  // The latest recording is there when the phrase is opened again, in its picture.
  useEffect(() => { if (practising || !sound || fullSaid || !takes?.last || state !== 'idle') return; const s = saidFrom(takes.last, p, sound, settings.range); if (s) { setSaid(s); setOld(true); } }, [sound, takes]); // eslint-disable-line react-hooks/exhaustive-deps
  const turnsOf = (p: Part, who: Who) => partTurns(sound, said, ...p).filter((t) => t.who === who);
  const voiceTurn = (): Turn[] => (!sound ? [] : part ? turnsOf(part, 'voice') : [{ who: 'voice', sound, from: 0, to: sound.secs }]), myTurn = (s = said): Turn[] => (part && s === said ? turnsOf(part, 'me') : s ? [{ who: 'me', sound: s.sound, from: Math.max(0, s.melody.mine.spans[0].start - 0.15), to: s.sound.secs }] : []);
  const play = (t: Turn[], how: { loop?: boolean; slow?: boolean } = {}) => {
    if (!t.length) return;
    player.play(t, { slow, loop: !!part && repeat, ...how });
    if (!practising) { if (t.some((x) => x.who === 'voice')) mark(slow ? 'listened-slowly' : 'listened'); if (t.some((x) => x.who === 'me')) mark('listened-back'); }
  };
  useEffect(() => { if (!player.playing) for (const k of ['listened', 'listened-slowly', 'listened-back'] as const) lines.current[k]?.pause(); }, [player.playing]);
  const began = useRef(false);
  useEffect(() => { if (auto && sound && !began.current && !said && !recording) { began.current = true; play(voiceTurn()); } }, [auto, sound]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = player.playing, whole = now && !now.loop && now.to - now.from > 0.6 * (now.who === 'voice' ? sound?.secs ?? 1 : said?.sound.secs ?? 1);
  const voiceOn = (!!whole || !!part) && now?.who === 'voice', meOn = (!!whole || !!part) && now?.who === 'me';
  const first = takes?.first && takes.last && takes.first.at !== takes.last.at ? takes.first : null;
  const hearFirst = () => { if (!first || !sound) return; const s = saidFrom(first, p, sound, settings.range); if (s) play(myTurn(s)); };

  // ------------------------------------------------------------ a part of it
  // A part plays only where its syllables are known. When the service didn't say, the voice's sound is listened to, once.
  const [timing, setTiming] = useState<'' | 'asking' | 'lost'>(''), [hint, setHint] = useState(() => !usedParts()), [wanted, setWanted] = useState<Parameters<OnPart> | null>(null), asked = useRef('');
  const unknown = !!sound && !sound.known, findParts = () => { asked.current = voiceKey; setTiming('asking'); void speak({ phrase: p.id, ...(voiceId ? { voice: voiceId } : {}), timing: true }).then(({ data }) => setTiming(data.timed ? '' : 'lost'), (e) => { console.error(e); asked.current = ''; setTiming('lost'); }); };
  useEffect(() => { if (unknown && !front && asked.current !== voiceKey) { if (timed) setTiming('lost'); else findParts(); } }, [unknown, front, voiceKey, timed]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPart(null); setWanted(null); setRepeat(false); }, [voiceKey, p.jyutping]);
  const letGo = () => { if (part || wanted) player.stop(); setPart(null); setWanted(null); setRepeat(false); }, over = () => { setRepeat(!repeat); if (repeat) player.stop(); else play(partTurns(sound, said, ...part!), { loop: true }); };
  const choose: OnPart = (to, more = {}) => {
    if (to && hint) { setHint(false); try { localStorage.setItem(PARTS, '1'); } catch { /* the hint comes once more */ } }
    if (!to) { letGo(); return; }
    if (!sound) return;
    if (!sound.known) { setWanted([to, more]); if (timing !== 'asking' && !timed) findParts(); return; }
    const all = widened(to, sound.joined); setPart(all); setWanted(null);
    if (!more.play) return;
    // The voice, and then the same part of the recording if there is one. Where the two stand apart, the one that was pressed.
    play(more.who ? turnsOf(all, more.who) : partTurns(sound, said, ...all), { loop: repeat });
  };
  useEffect(() => { if (wanted && sound?.known) choose(...wanted); }, [wanted, sound?.known]); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = !!part || !!wanted, line = useRef<HTMLDivElement>(null);
  // That it can't play is seen, wherever the press was.
  useEffect(() => { if (wanted && timing !== 'asking') line.current?.scrollIntoView({ block: 'nearest' }); }, [wanted, timing]);
  useEffect(() => {
    if (!chosen) return;
    const off = letGo, key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !(e.target as HTMLElement).closest('dialog, [role="dialog"]')) { e.preventDefault(); off(); } };
    // A press elsewhere lets go. The buttons that play it, and what is said about it, are no elsewhere.
    const click = (e: MouseEvent) => { if (e.detail && !(e.target as HTMLElement).closest('.cy-pic, .cy-time, button, a, input, textarea, .cy-bar')) off(); };
    window.addEventListener('keydown', key); document.addEventListener('click', click);
    return () => { window.removeEventListener('keydown', key); document.removeEventListener('click', click); };
  }, [chosen]); // eslint-disable-line react-hooks/exhaustive-deps
  const words = part ? syllables.slice(part[0], part[1] + 1).join(' ') : '', mineToo = !part || (!!said && foundIn(said, part));
  const hearPart = (i: number | null) => choose(i === null ? null : [i, i], { play: true });
  const shown = said && !recording, miss = !!shown && !said.checking && hardIn(said).some((h) => h.what !== 'stop');
  // What is said about a recording is at the top, and is seen when it comes.
  useEffect(() => { if (said && !old) sum.current?.scrollIntoView({ block: 'nearest' }); }, [said?.checking, said?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  const listenOn = voiceOn || !!now?.loop, listen = () => (listenOn ? player.stop() : play(voiceTurn())), slower = <button type="button" aria-pressed={slow} aria-label={part ? `${slow ? 'Slow: on' : 'Slower'}, ${words}` : undefined} onClick={() => { setSlow(!slow); if (part) play(voiceTurn(), { slow: !slow }); }}><SlowMark /><span>{slow ? 'Slow: on' : 'Slower'}</span></button>;
  /** Two syllables at least: one alone is often too short for anybody to be sure of. */
  const canPart = !!part && part[1] > part[0] && !!sound?.known && !!partWords(p, part);
  const sayPart = () => {
    player.stop(); setOld(false); setRepeat(false); setTrying(part); bit.setSaid(null); setShows('part');
    const w = partWords(p, part!)!, was = lines.current['said-part']; if (was && !was.ended) was.drop();
    lines.current['said-part'] = log.begin(p, 'said-part', { text: w.text, jyutping: w.jyutping, english: `Part of “${meaningsOf(p.english).first}”`, side: 'say' }, { wait: true }); bit.start();
  };
  const say = () => { if (recording) (sayingPart ? bit : saying).stop(); else if (canPart) sayPart(); else { player.stop(); setOne(!!part); setShows('whole'); setOld(false); setPart(null); setRepeat(false); if (lines.current.said && !lines.current.said.ended) lines.current.said.drop(); mark('said', true); saying.start(); } };
  // Every button is there from the start, so that each one stays in its place: Stop is where Say it was.
  const buttons = (
    <>
      {foot}
      {(front !== 'hear' || onShow) && <div className="cy-acts" role="group" aria-label="Listen and say it">
        {!front && <>
          {slower}
          <button type="button" className={practising || miss ? '' : 'cy-listen'} disabled={!sound || recording || busy} aria-label={part ? `${listenOn ? 'Stop' : 'Listen to'} ${words}` : undefined} onClick={listen}><UiIcon name={listenOn ? 'pause' : 'play'} size={24} /><span>{now?.loop || (part && listenOn) ? 'Stop' : 'Listen'}</span></button>
          <button type="button" aria-pressed={meOn} disabled={!shown || busy || !mineToo} aria-label={part ? `Listen to you, only ${words}` : 'Listen to you'} onClick={() => (meOn ? player.stop() : play(myTurn()))}><UiIcon name={meOn ? 'pause' : 'person'} size={24} /><span>You</span></button>
          <button type="button" disabled={!shown || busy || !mineToo} aria-label={`Listen to the voice, then to you${part ? `, only ${words}` : ''}`} onClick={() => play([...(inParts && !part ? turnsOf(said!.part!, 'voice') : voiceTurn()), ...myTurn()])}><UiIcon name="bothSides" size={24} /><span>Both</span></button>
        </>}
        {front !== 'hear' && <button type="button" className={'cy-mic' + (recording ? ' on' : miss ? ' is-main' : '')} disabled={!saying.can || busy || state === 'asking'} aria-label={recording || !canPart ? undefined : `${shown && !busy ? 'Say it again' : 'Say it'}, only ${words}`} onClick={say}><UiIcon name={recording ? 'videoStop' : 'mic'} size={24} /><span>{recording ? 'Stop' : shown && !busy ? 'Say it again' : 'Say it'}</span></button>}
        {front && onShow && <button type="button" className="cy-show" disabled={recording} onClick={onShow}><UiIcon name="eye" size={24} /><span>Show</span></button>}
      </div>}
    </>
  );
  return (
    <section className="cy-say">
      {/* One place for what is said about a recording, so that the picture stays where it is when the answer comes. */}
      <div ref={sum} className="cy-sumplace">
        {recording || busy ? <div className="cy-says cy-sum" role="status"><p>{busy ? 'One moment…' : state === 'asking' ? 'Waiting for your microphone…' : sayingPart ? <>Say only {syllables.slice(trying![0], trying![1] + 1).join(' ')}. Press Stop when you finish.</> : one ? 'Say the whole phrase. To say only a part, choose at least two syllables.' : 'Say it now. Press Stop when you finish.'}</p></div>
          : front ? null : shown && inParts ? <Summary said={bit.said!} syllables={syllables.slice(said.part![0], said.part![1] + 1)} picked={picked !== null && picked >= said.part![0] && picked <= said.part![1] ? picked - said.part![0] : null} onPick={(i) => hearPart(i === null ? null : i + said.part![0])} />
            : shown ? <Summary said={said} syllables={syllables} picked={picked} onPick={hearPart} /> : <div className="cy-says cy-sum"><p className="cy-quiet">Listen, then say it.</p></div>}
      </div>
      {front === 'hear' && <div className="cy-hear" role="group" aria-label="Listen"><button type="button" className="cy-big" aria-label={listenOn ? 'Stop' : 'Listen'} disabled={!sound} onClick={listen}><UiIcon name={listenOn ? 'pause' : 'play'} size={36} /></button>{slower}</div>}
      {front ? null : shown && !inParts && view === 'time' && sound ? <TimingPicture text={p.text} jyutping={p.jyutping} voice={sound} said={said} player={player} part={part} onPart={choose} />
        : <SoundPicture text={p.text} jyutping={p.jyutping} learn={learn} voice={sound} said={recording ? null : said} live={sayingPart ? bit.live : saying.live} recording={recording} only={sayingPart ? trying : null} player={player} part={part} onPart={choose} />}
      {!front && sound && <div className="cy-part" role="status" ref={line}>
        {part ? <><span>{!mineToo && shown && !busy && !said.checking && !recording ? (inParts && !(part[0] >= said.part![0] && part[1] <= said.part![1]) ? <><b>{words}</b> This isn’t in your last try at a part.</> : <>We couldn’t find this part in your recording.</>) : part[0] !== part[1] && sound.joined?.some((i) => i > part[0] && i <= part[1]) && part[1] - part[0] < 3 ? <><b>{words}</b> This voice runs them together.</> : <b>{words}</b>}</span><button type="button" className={'cy-link cy-repeat' + (repeat ? ' on' : '')} aria-pressed={repeat} aria-label={`Repeat ${words}`} onClick={over}><UiIcon name="sync" size={18} />Repeat</button><button type="button" className="cy-link is-icon" aria-label="Let go of this part" onClick={() => choose(null)}><UiIcon name="close" size={18} /></button></>
          : wanted ? <span>{timing === 'asking' ? 'Finding the syllables in this voice…' : 'We don’t know where each syllable is in this voice, so you can only hear and say the whole phrase.'}</span>
            : hint && !recording && !busy ? <span>Press a syllable to hear it, or drag across a few.</span> : null}
      </div>}
      {problem ? <p className="cy-says is-off" role="alert">{problem} <button type="button" className="cy-link" onClick={again}>Try again</button></p> : waiting && p.state !== 'waiting' && front !== 'say' ? <p className="cy-says" role="status">Making the voice…</p> : null}
      {player.failed && <p className="cy-says is-off" role="alert">The sound didn’t play. Press Listen again.</p>}
      {shown && !front && <div className="cy-viewrow">
        {partSaid && fullSaid && !busy && <Choice label="Which try is shown" value={shows} onChange={(v) => { player.stop(); setShows(v); }} options={[{ v: 'whole', label: 'Whole phrase' }, { v: 'part', label: syllables.slice(partSaid.part![0], partSaid.part![1] + 1).length < 4 ? syllables.slice(partSaid.part![0], partSaid.part![1] + 1).join(' ') : 'A part' }]} className="cy-view" />}
        {inParts ? !fullSaid && !busy && <p className="cy-when">You said only {syllables.slice(said.part![0], said.part![1] + 1).join(' ')}.</p> : <Choice label="How the two are shown" value={view} onChange={setView} options={[{ v: 'lined', label: 'Lined up' }, { v: 'time', label: 'Real timing' }]} className="cy-view" />}
        {!busy && !said.checking && (said.problem || fresh) && <p className="cy-isnt">{said.problem || 'This shows what a listener would probably understand. It isn’t a mark.'}</p>}
      </div>}
      {error && <p className="cy-says is-off" role="alert">{error}</p>}
      {!practising && shown && old && !busy && <p className="cy-when">Recorded {new Date(said.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}</p>}
      {!practising && first && !recording && !busy && <button type="button" className="cy-link" onClick={hearFirst}><UiIcon name="history" size={18} />Play your first recording</button>}
      {bar && createPortal(buttons, bar)}
    </section>
  );
}
